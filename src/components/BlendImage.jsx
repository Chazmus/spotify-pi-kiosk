import { useEffect, useLayoutEffect, useState } from "react";
import "./BlendImage.css";

const BLEND_MS = 650;

export function BlendImage({ src, imageKey, className = "", alt = "" }) {
  const [layers, setLayers] = useState(() =>
    src ? [{ key: imageKey ?? src, src }] : []
  );

  useLayoutEffect(() => {
    if (!src) {
      setLayers([]);
      return;
    }
    const key = imageKey ?? src;
    setLayers((prev) => {
      const last = prev[prev.length - 1];
      if (last?.key === key) return prev;
      return [...prev.slice(-1), { key, src }];
    });
  }, [imageKey, src]);

  useEffect(() => {
    if (layers.length < 2) return undefined;
    const outgoingKey = layers[0].key;
    const timer = setTimeout(() => {
      setLayers((prev) => prev.filter((layer) => layer.key !== outgoingKey));
    }, BLEND_MS);
    return () => clearTimeout(timer);
  }, [layers]);

  if (!layers.length) return null;

  return (
    <div className={`blendStack ${className}`.trim()} aria-hidden={!alt}>
      {layers.map((layer, index) => {
        const isTop = index === layers.length - 1;
        const role = layers.length > 1 ? (isTop ? "in" : "out") : "hold";
        return (
          <img
            key={layer.key}
            className={`blendLayer blendLayer--${role}`}
            src={layer.src}
            alt={isTop ? alt : ""}
            draggable={false}
          />
        );
      })}
    </div>
  );
}
