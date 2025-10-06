import React from "react";
import WebGLPaintSplatter from "./WebGLPaintSplatter";
import { isSafari } from "../../utils/util";

export default function ColorSplatter({ backgroundImage, children }) {
  // We stop the mousedown event from propagating to the underlying canvas.
  const handleMouseDown = (e) => {
    e.stopPropagation();
  };

  const isSplatterEnabled = !isSafari() ? true : false;

  return (
    <div
      style={{
        margin: 0,
        padding: 0,
        position: "relative",
        width: "100%",
        height: "100%",
        backgroundImage: `url(${backgroundImage})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      {React.Children.map(children, (child) => {
        if (React.isValidElement(child)) {
          return React.cloneElement(child, { onMouseDown: handleMouseDown });
        }
        return child;
      })}
      {isSplatterEnabled && (
        <>
          <WebGLPaintSplatter />
          <div
            style={{
              position: "absolute",
              top: "20px",
              left: "50%",
              transform: "translateX(-50%)",
              color: "white",
              fontFamily: "sans-serif",
              fontSize: "1rem",
              backgroundColor: "rgba(0,0,0,0.5)",
              padding: "10px 20px",
              borderRadius: "8px",
              pointerEvents: "none",
              textAlign: "center",
              zIndex: 10,
              width: "max-content",
            }}
          >
            Click to Splatter Paint
          </div>
        </>
      )}
    </div>
  );
}
