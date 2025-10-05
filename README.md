# React WebGL Paint Splatter Effect

High-performance, interactive paint splatter effect for React using WebGL shaders with Three.js.

## Demo

**Live Preview:** [https://react-webgl-paint-splatter.onrender.com/](https://react-webgl-paint-splatter.onrender.com)

## Features

- **WebGL Rendering**: GPU-accelerated with custom GLSL fragment shaders
- **Interactive**: Click to create splatters + automatic generation
- **Procedural**: Unique splatter shapes using noise functions
- **Optimized**: Circular buffer, dirty flag uniforms, ResizeObserver

## Performance Optimizations

- **Circular Buffer**: Fixed-size array prevents expensive array operations
- **Dirty Flag**: CPU-to-GPU transfers only when needed
- **ResizeObserver**: Responsive canvas sizing for complex layouts

## How It Works

Single `THREE.PlaneGeometry` rendered via fragment shader that:

1. Iterates through splatter data uniforms
2. Calculates age and filters expired splatters
3. Generates organic shapes using noise functions
4. Animates radius growth and alpha fade
5. Blends overlapping splatter colors

## Installation

```bash
npm install three
# or
yarn add three
```

## Usage

```jsx
import WebGLPaintSplatter from "./WebGLPaintSplatter";

// Ensure parent has position: relative
<WebGLPaintSplatter />;
```

## Architecture

Configured as a **remote microfrontend** with CRACO and container queries for responsive styling.

## License

MIT License

## Author

**[Devi R](https://www.linkedin.com/in/devi-r-06bb94a7)**
