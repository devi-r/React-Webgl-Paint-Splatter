import React, { useRef, useEffect } from "react";
import * as THREE from "three";

// CONSTANTS
const MAX_SPLATTERS = 50;
const AUTO_SPLATTER_INTERVAL = 750; // in milliseconds
const POSSIBLE_SCALES = [0.25, 0.75, 0.15, 0.5, 0.35, 0.65];
const SPLATTER_LIFESPAN = 4.5; // How long a splatter lives, in seconds.

// Optimization: A debounce utility to prevent the resize handler from firing too often.
function debounce(func, delay) {
  let timeout;
  return function (...args) {
    const context = this;
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(context, args), delay);
  };
}

const WebGLPaintSplatter = () => {
  const mountRef = useRef(null);
  // Using refs for three.js objects that persist across renders
  const rendererRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const materialRef = useRef(null);
  const clockRef = useRef(new THREE.Clock());

  // Refs for splatter data and state
  const splattersRef = useRef(new Array(MAX_SPLATTERS).fill(null));
  const currentSplatterIndexRef = useRef(0);
  const activeSplatterCountRef = useRef(0);
  const uniformsNeedUpdateRef = useRef(false);

  useEffect(() => {
    const currentMount = mountRef.current;
    if (!currentMount) return;

    // --- Basic Three.js Setup ---
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
    });
    rendererRef.current = renderer;

    // FIX 1: Correctly handle device pixel ratio for high-DPI screens (like mobile)
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(currentMount.clientWidth, currentMount.clientHeight);
    currentMount.appendChild(renderer.domElement);

    sceneRef.current = new THREE.Scene();
    cameraRef.current = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // Pre-allocate arrays for splatter data to avoid allocations in the render loop
    const splatterData = {
      centers: new Float32Array(MAX_SPLATTERS * 2),
      colors: new Float32Array(MAX_SPLATTERS * 3),
      props: new Float32Array(MAX_SPLATTERS * 3), // .x = startTime, .y = seed, .z = scale
    };

    // FIX 1 (cont.): Get the actual drawing buffer size for the resolution uniform
    const initialResolution = new THREE.Vector2();
    renderer.getDrawingBufferSize(initialResolution);

    const uniforms = {
      u_time: { value: 0.0 },
      u_resolution: { value: initialResolution },
      u_lifespan: { value: SPLATTER_LIFESPAN }, // CODE QUALITY: Pass lifespan as a uniform
      u_splatter_count: { value: 0 },
      u_centers: { value: splatterData.centers },
      u_colors: { value: splatterData.colors },
      u_props: { value: splatterData.props },
    };

    const geometry = new THREE.PlaneGeometry(2, 2);
    const vertexShader = `void main() { gl_Position = vec4(position, 1.0); }`;

    // Updated fragment shader to use the u_lifespan uniform
    const fragmentShader = `
      uniform vec2 u_resolution;
      uniform float u_time;
      uniform float u_lifespan;
      uniform int u_splatter_count;

      uniform vec2 u_centers[${MAX_SPLATTERS}];
      uniform vec3 u_colors[${MAX_SPLATTERS}];
      uniform vec3 u_props[${MAX_SPLATTERS}]; // .x = startTime, .y = seed, .z = scale

      // Helper functions for noise generation
      float rand(vec2 co){ return fract(sin(dot(co.xy, vec2(12.9898,78.233))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f*f*(3.0-2.0*f);
        float n = dot(i, vec2(1.0, 57.0));
        return mix(mix(rand(i), rand(i+vec2(1.0, 0.0)), f.x), mix(rand(i+vec2(0.0, 1.0)), rand(i+vec2(1.0, 1.0)), f.x), f.y);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_resolution.xy;
        vec4 finalColor = vec4(0.0, 0.0, 0.0, 0.0);

        for (int i = 0; i < ${MAX_SPLATTERS}; i++) {
          if (i >= u_splatter_count) break;
          
          float startTime = u_props[i].x;
          float age = u_time - startTime;
          // Use the uniform for lifespan check
          if (age > u_lifespan) continue;

          vec2 center = u_centers[i];
          vec3 color = u_colors[i];
          float seed = u_props[i].y;
          float scale = u_props[i].z;

          vec2 to_pixel = uv - center;
          // Correct for aspect ratio to make splatters circular
          to_pixel.x *= u_resolution.x / u_resolution.y;
          
          float dist = length(to_pixel);
          float angle = atan(to_pixel.y, to_pixel.x);
          
          // Generate a noisy, organic splatter shape
          float noise_val = noise(vec2(angle * 3.0, seed * 100.0));
          float splatter_radius = (0.05 + noise_val * 0.1) * (age * 0.8 + 0.5);
          splatter_radius *= scale;
          splatter_radius *= 0.8 + noise(uv * 15.0 + seed * 50.0) * 0.2;

          if (dist < splatter_radius) {
            // Fade out the splatter as it approaches its lifespan
            float life_alpha = smoothstep(u_lifespan, u_lifespan - 1.0, age);
            // Soften the edges of the splatter
            float edge_alpha = 1.0 - smoothstep(splatter_radius - 0.01, splatter_radius, dist);
            float alpha = edge_alpha * life_alpha;
            // Blend the new splatter color with the existing colors
            finalColor = mix(finalColor, vec4(color, 1.0), alpha);
          }
        }
        gl_FragColor = finalColor;
      }
    `;

    materialRef.current = new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
    });

    const mesh = new THREE.Mesh(geometry, materialRef.current);
    sceneRef.current.add(mesh);

    // --- Logic and Handlers ---
    const updateSplatterUniforms = () => {
      const splatters = splattersRef.current;
      const count = activeSplatterCountRef.current;
      materialRef.current.uniforms.u_splatter_count.value = count;

      for (let i = 0; i < count; i++) {
        const s = splatters[i];
        if (!s) continue;
        splatterData.centers[i * 2] = s.center.x;
        splatterData.centers[i * 2 + 1] = s.center.y;
        splatterData.colors[i * 3] = s.color.r;
        splatterData.colors[i * 3 + 1] = s.color.g;
        splatterData.colors[i * 3 + 2] = s.color.b;
        splatterData.props[i * 3] = s.startTime;
        splatterData.props[i * 3 + 1] = s.seed;
        splatterData.props[i * 3 + 2] = s.scale;
      }

      // Mark uniforms as needing an update
      materialRef.current.uniforms.u_centers.needsUpdate = true;
      materialRef.current.uniforms.u_colors.needsUpdate = true;
      materialRef.current.uniforms.u_props.needsUpdate = true;
    };

    const addSplatter = (x, y) => {
      const index = currentSplatterIndexRef.current;
      const randomScale =
        POSSIBLE_SCALES[Math.floor(Math.random() * POSSIBLE_SCALES.length)];

      // Use a circular buffer to manage splatters
      splattersRef.current[index] = {
        center: new THREE.Vector2(x, y),
        startTime: clockRef.current.getElapsedTime(),
        color: new THREE.Color().setHSL(Math.random(), 0.7, 0.6),
        seed: Math.random(),
        scale: randomScale,
      };

      currentSplatterIndexRef.current = (index + 1) % MAX_SPLATTERS;
      if (activeSplatterCountRef.current < MAX_SPLATTERS) {
        activeSplatterCountRef.current++;
      }
      uniformsNeedUpdateRef.current = true;
    };

    const createRandomSplatter = () =>
      addSplatter(Math.random(), Math.random());

    // FIX 2: Unified handler for both mouse clicks and touch taps
    const handleInteraction = (event) => {
      // Prevent scrolling on mobile when tapping the canvas
      if (event.type === "touchstart") {
        event.preventDefault();
      }

      const rect = renderer.domElement.getBoundingClientRect();
      const x = event.touches ? event.touches[0].clientX : event.clientX;
      const y = event.touches ? event.touches[0].clientY : event.clientY;

      if (x === undefined || y === undefined) return;

      const splatterX = (x - rect.left) / rect.width;
      // Invert Y coordinate to match WebGL's coordinate system (0,0 is bottom-left)
      const splatterY = 1.0 - (y - rect.top) / rect.height;

      // Ensure the splatter is within the canvas bounds
      if (
        splatterX >= 0 &&
        splatterX <= 1 &&
        splatterY >= 0 &&
        splatterY <= 1
      ) {
        addSplatter(splatterX, splatterY);
      }
    };

    // --- Event Listeners and Render Loop ---
    currentMount.addEventListener("mousedown", handleInteraction);
    currentMount.addEventListener("touchstart", handleInteraction, {
      passive: false,
    });

    const autoSplatterInterval = setInterval(
      createRandomSplatter,
      AUTO_SPLATTER_INTERVAL
    );

    // FIX 1 (cont.): Use getDrawingBufferSize in the resize handler as well
    const handleResize = debounce(() => {
      if (!currentMount || !rendererRef.current || !materialRef.current) return;

      const width = currentMount.clientWidth;
      const height = currentMount.clientHeight;
      rendererRef.current.setSize(width, height);

      const resolution = new THREE.Vector2();
      rendererRef.current.getDrawingBufferSize(resolution);
      materialRef.current.uniforms.u_resolution.value.set(
        resolution.x,
        resolution.y
      );
    }, 100);

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(currentMount);

    let animationFrameId;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);

      const elapsedTime = clockRef.current.getElapsedTime();
      materialRef.current.uniforms.u_time.value = elapsedTime;

      // Only update uniforms when new splatters are added
      if (uniformsNeedUpdateRef.current) {
        updateSplatterUniforms();
        uniformsNeedUpdateRef.current = false;
      }

      renderer.render(sceneRef.current, cameraRef.current);
    };
    animate();

    // --- Cleanup ---
    return () => {
      cancelAnimationFrame(animationFrameId);
      clearInterval(autoSplatterInterval);
      resizeObserver.disconnect();

      currentMount.removeEventListener("mousedown", handleInteraction);
      currentMount.removeEventListener("touchstart", handleInteraction);

      // Safely remove the canvas element
      if (renderer.domElement && currentMount.contains(renderer.domElement)) {
        currentMount.removeChild(renderer.domElement);
      }

      // Dispose of Three.js resources to prevent memory leaks
      geometry.dispose();
      materialRef.current.dispose();
      renderer.dispose();
    };
  }, []); // Empty dependency array ensures this effect runs only once

  return (
    <div
      ref={mountRef}
      style={{
        width: "100%",
        height: "100%",
        position: "absolute",
        top: 0,
        left: 0,
        zIndex: 1,
        overflow: "hidden",
        cursor: "crosshair",
      }}
      aria-hidden="true" // Decorative element, hide from screen readers
    />
  );
};

export default WebGLPaintSplatter;
