## **Technical Documentation: Interactive WebGL Paint Splatter Effect**

### 1\. Overview

This document outlines the technical architecture and implementation of the interactive WebGL paint splatter feature. The primary goal of this feature is to provide a visually engaging, decorative background effect that users can interact with by clicking or tapping on the screen.

The effect is rendered using **WebGL** via the **Three.js** library for high performance, offloading the animation and rendering logic to the GPU. The entire effect is encapsulated within two React components, ensuring modularity and easy integration into the existing application.

**Core Technologies:**

  * **React:** For component structure, state management, and lifecycle hooks.
  * **Three.js:** A high-level library that simplifies working with the WebGL API.
  * **GLSL (OpenGL Shading Language):** Custom vertex and fragment shaders are used to define the appearance and behavior of the paint splatters directly on the GPU.

-----

### 2\. System Architecture

The system is composed of two primary components, `ColorSplatter` and `WebGLPaintSplatter`, which follow a **Container and Presentational Component** pattern.

#### 2.1. Component Architecture

  * **`ColorSplatter` (Container Component):**

      * Acts as the main wrapper and controller for the effect.
      * **Responsibilities:**
        1.  **Rendering Layout:** Sets up the parent `div` with a specified background image and positions its children elements.
        2.  **Conditional Rendering:** Contains logic to enable or disable the WebGL effect based on environment checks (e.g., disabling on Safari where WebGL performance or compatibility might be a concern).
        3.  **Event Handling & Propagation:** Intercepts `mousedown` events on its children elements to prevent them from unintentionally triggering the splatter effect on the canvas layered underneath. This separation is critical for allowing UI elements to be clickable without side effects.

  * **`WebGLPaintSplatter` (Presentational Component):**

      * A self-contained, highly-specialized component responsible for all WebGL rendering.
      * **Responsibilities:**
        1.  **Canvas Management:** Creates and manages the `<canvas>` element where the Three.js scene is rendered.
        2.  **Three.js Scene Setup:** Initializes the renderer, scene, and an orthographic camera. An orthographic camera is used because this is a 2D effect, so no perspective is needed.
        3.  **Shader Logic:** Manages the GLSL fragment shader, which contains the core mathematical logic for drawing the splatters.
        4.  **Interaction:** Listens for user input (clicks and touches) on its own canvas element to trigger the creation of new splatters.
        5.  **Animation Loop:** Runs the `requestAnimationFrame` loop to update uniforms (like time) and re-render the scene.

#### 2.2. Rendering Architecture

The rendering approach is highly efficient, designed to minimize CPU usage. Instead of creating hundreds of individual objects (meshes) for each splatter, we render a **single plane (`PlaneGeometry`)** that covers the entire viewport.

The visual magic happens entirely within the **fragment shader**.

**The data flow is as follows:**

1.  **User Interaction (React):** A user clicks on the canvas. The `handleInteraction` function in the React component captures the screen coordinates.
2.  **Data Processing (JavaScript):** These coordinates are normalized (converted to a 0-1 range) and stored in JavaScript arrays (`splattersRef`). Information about the splatter (center position, color, start time, scale, etc.) is added to these arrays.
3.  **Data Transfer (Three.js):** On the next animation frame, these arrays are passed to the shader via **uniforms**. Uniforms are global variables that bridge the gap between our JavaScript code (CPU) and our GLSL shader code (GPU).
4.  **Pixel Rendering (GLSL/GPU):** The fragment shader executes for every single pixel of the canvas. For each pixel, it loops through the array of splatter data. It calculates the pixel's distance from each splatter's center, applies noise and animation logic based on time, and determines its final color. If the pixel is not part of any splatter, it is rendered as transparent (`alpha = 0.0`).

This architecture ensures that the CPU's main thread is only responsible for handling user input and updating a few small arrays, while the GPU handles the heavy lifting of per-pixel calculations.

-----

### 3\. Implementation Details & Code Logic

#### 3.1. `ColorSplatter.js` - The Controller

  * **Event Propagation Control:** The most critical logic here is the use of `React.Children.map` and `React.cloneElement`.
    ```javascript
    React.Children.map(children, (child) => {
      if (React.isValidElement(child)) {
        return React.cloneElement(child, { onMouseDown: handleMouseDown });
      }
      return child;
    });
    ```
    This code iterates over any child elements passed to `ColorSplatter`. For each valid React element, it clones it and injects a new `onMouseDown` prop. This prop calls `e.stopPropagation()`, which prevents the click event from "bubbling up" and reaching the underlying `WebGLPaintSplatter` canvas. This is a robust way to ensure UI elements remain functional without triggering the background effect.

#### 3.2. `WebGLPaintSplatter.js` - The Renderer

This component leverages several advanced concepts for performance and maintainability.

  * **State Management with `useRef`:**

      * All Three.js objects (`renderer`, `scene`, `camera`, `material`) and mutable data that does not need to trigger a re-render (`splattersRef`, `clockRef`) are stored in `useRef` hooks. This is the standard and most performant pattern for integrating Three.js with React, as it avoids re-creating the scene on every state change.

  * **Data Management with a Circular Buffer:**

      * To avoid performance issues from array re-allocations or garbage collection, we use a fixed-size array (`splattersRef`) and a "circular buffer" pattern.
      * `MAX_SPLATTERS` defines the array size.
      * `currentSplatterIndexRef` points to the next slot to be filled.
      * When a new splatter is added, it overwrites the oldest one in the buffer using the modulo operator: `currentSplatterIndexRef.current = (index + 1) % MAX_SPLATTERS;`.
      * This is extremely efficient as it reuses memory and avoids growing or shrinking arrays within the animation loop.

  * **Performance Optimizations:**

    1.  **Conditional Uniform Updates:** Pushing large data arrays to the GPU is an expensive operation. We avoid doing this on every frame. The `uniformsNeedUpdateRef` flag is set to `true` only when a new splatter is added. The `updateSplatterUniforms()` function, which transfers the data, is only called inside the animation loop if this flag is true. This is a critical optimization.
    2.  **Debounced Resize Handler:** The `handleResize` function, which recalculates canvas size and aspect ratio, is wrapped in a `debounce` utility. This prevents it from firing excessively during a window resize event, which would cause performance stuttering. `ResizeObserver` is used as a modern and more performant alternative to the `window.addEventListener('resize', ...)` pattern.
    3.  **Resource Cleanup:** The `useEffect` hook returns a cleanup function. This is vital for preventing memory leaks. When the component unmounts, this function disposes of all Three.js geometries, materials, and the renderer, freeing up GPU memory. It also removes all event listeners.

  * **The Fragment Shader Logic (`fragmentShader`):**

      * **Uniforms:** The shader receives data from JavaScript via uniforms like `u_time` (for animation), `u_resolution` (for aspect ratio correction), and the splatter data arrays (`u_centers`, `u_colors`, `u_props`).
      * **Aspect Ratio Correction:** The line `to_pixel.x *= u_resolution.x / u_resolution.y;` is essential. It ensures that the splatters appear as circles rather than being stretched into ellipses on non-square screens.
      * **Organic Shape Generation:** The splatter's radius is not a constant value. It's modulated by a noise function based on the angle from the center: `float noise_val = noise(vec2(angle * 3.0, seed * 100.0));`. This is what gives the splatters their organic, non-uniform shape.
      * **Animation & Lifetime:**
          * The splatter grows over time: `(age * 0.8 + 0.5)`.
          * It fades out as it nears its end of life. The `smoothstep` function creates a smooth transition from full opacity to transparent: `float life_alpha = smoothstep(u_lifespan, u_lifespan - 1.0, age);`.
      * **Color Blending:** `finalColor = mix(finalColor, vec4(color, 1.0), alpha);` blends the current splatter's color with the colors from previously calculated splatters for that pixel. This allows splatters to overlap realistically.

-----

### 4\. Potential Improvements & Considerations

  * **Performance:** For an extremely high number of splatters, this approach could be further optimized by drawing to a render target (off-screen buffer) instead of recalculating all splatters every frame. However, for the current `MAX_SPLATTERS` limit, the shader approach is highly effective.
  * **Accessibility:** The component correctly uses `aria-hidden="true"` as it's purely decorative. We could further enhance this by tying the `autoSplatterInterval` to a `prefers-reduced-motion` media query check.
  * **Customization:** The component could be made more reusable by accepting props for `MAX_SPLATTERS`, `SPLATTER_LIFESPAN`, and a color palette instead of using hardcoded constants.
  * **Splatter Textures:** For more complex splatter shapes, a texture (sprite sheet) of different splatter alpha masks could be used instead of generating the shape procedurally with noise. The shader would then sample this texture to determine the shape.
