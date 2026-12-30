import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { clamp } from '../lib/geometry';

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  /** Above 1 gives small values more of the track. */
  curve?: number;
  step?: number;
  vertical?: boolean;
  className?: string;
  valueText?: string;
  onStart?: () => void;
  onChange: (value: number) => void;
  onEnd?: () => void;
  children?: ReactNode;
}

export function Slider(props: SliderProps) {
  const { label, value, min, max, curve = 1, step = 1, vertical, className = '', valueText, children } = props;
  const trackRef = useRef<HTMLDivElement>(null);
  const position = Math.pow((clamp(value, min, max) - min) / (max - min), 1 / curve);

  function setFromPointer(e: PointerEvent) {
    const track = (trackRef.current as HTMLDivElement).getBoundingClientRect();
    const raw = vertical ? (track.bottom - e.clientY) / track.height : (e.clientX - track.left) / track.width;
    const next = min + Math.pow(clamp(raw, 0, 1), curve) * (max - min);
    props.onChange(Math.round(next / step) * step);
  }

  function handleKeyDown(e: KeyboardEvent) {
    const direction = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (!direction) return;
    // Arrows would otherwise also move the selected element.
    e.stopPropagation();
    e.preventDefault();
    props.onChange(clamp(value + direction * step, min, max));
  }

  return (
    <div
      className={`slider ${vertical ? 'slider--vertical' : ''} ${className}`}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      onKeyDown={handleKeyDown}
      onPointerDown={function start(e) {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        props.onStart?.();
        setFromPointer(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && setFromPointer(e)}
      onLostPointerCapture={() => props.onEnd?.()}
    >
      <div ref={trackRef} className="slider__track">
        {children}
        <div className="slider__fill" style={vertical ? { height: `${position * 100}%` } : { width: `${position * 100}%` }} />
        <div className="slider__knob" style={vertical ? { bottom: `${position * 100}%` } : { left: `${position * 100}%` }} />
      </div>
    </div>
  );
}
