import React, { useRef, useEffect } from "react";
import * as THREE from "three";

// CONSTANTS
const MAX_SPLATTERS = 50;
const AUTO_SPLATTER_INTERVAL = 750; // in milliseconds
const POSSIBLE_SCALES = [0.25, 0.75, 0.15, 1, 0.5, 0.35, 0.65];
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
  const rendererRef = useRef(null);
  const sceneRef = useRef(null);
  const cameraRef = useRef(null);
  const materialRef = useRef(null);
  const clockRef = useRef(new THREE.Clock());

  const splattersRef = useRef(new Array(MAX_SPLATTERS).fill(null));
  const currentSplatterIndexRef = useRef(0);
  const activeSplatterCountRef = useRef(0);
  const uniformsNeedUpdateRef = useRef(false);

  useEffect(() => {
    const currentMount = mountRef.current;
    if (!currentMount) return;

    // --- Basic Three.js Setup ---
    rendererRef.current = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
    });
    const renderer = rendererRef.current;
    renderer.setSize(currentMount.clientWidth, currentMount.clientHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    currentMount.appendChild(renderer.domElement);

    sceneRef.current = new THREE.Scene();
    cameraRef.current = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const splatterData = {
      centers: new Float32Array(MAX_SPLATTERS * 2),
      colors: new Float32Array(MAX_SPLATTERS * 3),
      props: new Float32Array(MAX_SPLATTERS * 3), // startTime, seed, scale
    };

    const uniforms = {
      u_time: { value: 0.0 },
      u_resolution: {
        value: new THREE.Vector2(
          currentMount.clientWidth,
          currentMount.clientHeight
        ),
      },
      u_splatter_count: { value: 0 },
      u_centers: { value: splatterData.centers },
      u_colors: { value: splatterData.colors },
      u_props: { value: splatterData.props },
    };

    const geometry = new THREE.PlaneGeometry(2, 2);
    const vertexShader = `void main() { gl_Position = vec4(position, 1.0); }`;
    const fragmentShader = `
      uniform vec2 u_resolution;
      uniform float u_time;
      uniform int u_splatter_count;

      uniform vec2 u_centers[${MAX_SPLATTERS}];
      uniform vec3 u_colors[${MAX_SPLATTERS}];
      uniform vec3 u_props[${MAX_SPLATTERS}]; // .x = startTime, .y = seed, .z = scale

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
          if (age > ${SPLATTER_LIFESPAN.toFixed(1)}) continue;

          vec2 center = u_centers[i];
          vec3 color = u_colors[i];
          float seed = u_props[i].y;
          float scale = u_props[i].z;

          vec2 to_pixel = uv - center;
          to_pixel.x *= u_resolution.x / u_resolution.y;
          float dist = length(to_pixel);
          float angle = atan(to_pixel.y, to_pixel.x);
          
          float noise_val = noise(vec2(angle * 3.0, seed * 100.0));
          float splatter_radius = (0.05 + noise_val * 0.1) * (age * 0.8 + 0.5);
          splatter_radius *= scale;
          splatter_radius *= 0.8 + noise(uv * 15.0 + seed * 50.0) * 0.2;

          if (dist < splatter_radius) {
            float life_alpha = smoothstep(${SPLATTER_LIFESPAN.toFixed(
              1
            )}, ${SPLATTER_LIFESPAN.toFixed(1)} - 1.0, age);
            float edge_alpha = 1.0 - smoothstep(splatter_radius - 0.01, splatter_radius, dist);
            float alpha = edge_alpha * life_alpha;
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

      materialRef.current.uniforms.u_centers.needsUpdate = true;
      materialRef.current.uniforms.u_colors.needsUpdate = true;
      materialRef.current.uniforms.u_props.needsUpdate = true;
    };

    const addSplatter = (x, y) => {
      const index = currentSplatterIndexRef.current;
      const randomScale =
        POSSIBLE_SCALES[Math.floor(Math.random() * POSSIBLE_SCALES.length)];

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

    const handleClick = (event) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const mouseX = (event.clientX - rect.left) / rect.width;
      const mouseY = 1.0 - (event.clientY - rect.top) / rect.height;
      addSplatter(mouseX, mouseY);
    };

    const createRandomSplatter = () =>
      addSplatter(Math.random(), Math.random());

    // --- Event Listeners and Render Loop ---
    currentMount.addEventListener("mousedown", handleClick);
    const autoSplatterInterval = setInterval(
      createRandomSplatter,
      AUTO_SPLATTER_INTERVAL
    );

    // --- NEW: Use ResizeObserver for robust resizing ---
    const handleResize = debounce(() => {
      if (!currentMount || !rendererRef.current || !materialRef.current) return;
      const width = currentMount.clientWidth;
      const height = currentMount.clientHeight;

      rendererRef.current.setSize(width, height);
      materialRef.current.uniforms.u_resolution.value.set(width, height);
    }, 100);

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(currentMount);

    let animationFrameId;
    const animate = () => {
      const elapsedTime = clockRef.current.getElapsedTime();
      materialRef.current.uniforms.u_time.value = elapsedTime;

      if (uniformsNeedUpdateRef.current) {
        updateSplatterUniforms();
        uniformsNeedUpdateRef.current = false;
      }

      renderer.render(sceneRef.current, cameraRef.current);
      animationFrameId = requestAnimationFrame(animate);
    };
    animate();

    // --- Cleanup ---
    return () => {
      cancelAnimationFrame(animationFrameId);
      clearInterval(autoSplatterInterval);

      // NEW: Disconnect the observer
      resizeObserver.disconnect();

      currentMount.removeEventListener("mousedown", handleClick);
      if (renderer.domElement) {
        // Check if renderer.domElement is still a child before removing
        if (currentMount.contains(renderer.domElement)) {
          currentMount.removeChild(renderer.domElement);
        }
      }

      geometry.dispose();
      materialRef.current.dispose();
      renderer.dispose();
    };
  }, []);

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
    />
  );
};

export default WebGLPaintSplatter;
