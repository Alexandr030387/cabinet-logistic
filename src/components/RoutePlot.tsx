import { useEffect, useRef, useState } from "react";
import { LocateFixed, Minus, Plus } from "lucide-react";

import { DEPOT, orderedJobs, type Job, type Truck } from "@/lib/dispatchTypes";
import { coordinateToSvg, legMetrics } from "@/lib/geoMath";
import { cityPresets } from "@/lib/mockData";

const WIDTH = 1000;
const HEIGHT = 640;

export function RoutePlot({
  jobs,
  trucks,
  date,
  onJob,
}: {
  jobs: Job[];
  trucks: Truck[];
  date: string;
  onJob: (job: Job) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState({ x: 0, y: 0, z: 1 });
  const [hover, setHover] = useState<{ job: Job; km: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  const point = (clientX: number, clientY: number) => {
    const rectangle = svgRef.current!.getBoundingClientRect();

    return {
      x: ((clientX - rectangle.left) * WIDTH) / rectangle.width,
      y: ((clientY - rectangle.top) * HEIGHT) / rectangle.height,
    };
  };

  const zoom = (
    factor: number,
    centerX = WIDTH / 2,
    centerY = HEIGHT / 2,
  ) => {
    setView((previous) => {
      const nextZoom = Math.min(5, Math.max(0.5, previous.z * factor));
      const scale = nextZoom / previous.z;

      return {
        z: nextZoom,
        x: centerX - (centerX - previous.x) * scale,
        y: centerY - (centerY - previous.y) * scale,
      };
    });
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const position = point(event.clientX, event.clientY);
      const lineMultiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1;
      const delta = event.deltaY * lineMultiplier;

      zoom(Math.exp(-delta * 0.0015), position.x, position.y);
    };

    svg.addEventListener("wheel", handleWheel, { passive: false });
    return () => svg.removeEventListener("wheel", handleWheel);
  }, []);

  return (
    <div className="plot-panel panel">
      <div className="panel-title">
        <div>
          <h3>Greater Calgary routes</h3>
          <p>Coordinate-based overview · depot-centered</p>
        </div>
        <span className="badge neutral">No map services</span>
      </div>

      <div className="plot-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label="Interactive coordinate route plot"
          style={{ touchAction: "none" }}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            pointers.current.set(
              event.pointerId,
              point(event.clientX, event.clientY),
            );
          }}
          onPointerMove={(event) => {
            const previous = pointers.current.get(event.pointerId);
            if (!previous) return;

            const position = point(event.clientX, event.clientY);
            const otherPointer = [...pointers.current.entries()].find(
              ([pointerId]) => pointerId !== event.pointerId,
            )?.[1];

            if (otherPointer) {
              const oldDistance = Math.hypot(
                previous.x - otherPointer.x,
                previous.y - otherPointer.y,
              );
              const newDistance = Math.hypot(
                position.x - otherPointer.x,
                position.y - otherPointer.y,
              );

              if (oldDistance > 0) {
                zoom(
                  newDistance / oldDistance,
                  (position.x + otherPointer.x) / 2,
                  (position.y + otherPointer.y) / 2,
                );
              }
            } else {
              setView((current) => ({
                ...current,
                x: current.x + position.x - previous.x,
                y: current.y + position.y - previous.y,
              }));
            }

            pointers.current.set(event.pointerId, position);
          }}
          onPointerUp={(event) => pointers.current.delete(event.pointerId)}
          onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
        >
          <defs>
            <pattern
              id="dot-grid"
              width="24"
              height="24"
              patternUnits="userSpaceOnUse"
            >
              <circle cx="1" cy="1" r="1" className="grid-dot" />
            </pattern>
          </defs>

          <rect width={WIDTH} height={HEIGHT} fill="url(#dot-grid)" />

          <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
            {[10, 25, 50, 75].map((radius) => (
              <g key={radius}>
                <circle
                  cx={WIDTH / 2}
                  cy={HEIGHT / 2}
                  r={radius / 0.3}
                  className="range-ring"
                />
                <text
                  x={WIDTH / 2 + 6}
                  y={HEIGHT / 2 - radius / 0.3 + 14}
                  className="range-label"
                >
                  {radius} km
                </text>
              </g>
            ))}

            {cityPresets.map((city) => {
              const position = coordinateToSvg(city, WIDTH, HEIGHT, 0.3);
              return (
                <text
                  key={city.city}
                  x={position.x}
                  y={position.y - 20}
                  className="zone-label"
                  textAnchor="middle"
                >
                  {city.city.toUpperCase()}
                </text>
              );
            })}

            {trucks.map((truck) => {
              const route = orderedJobs(jobs, truck.id, date);
              const points = [DEPOT, ...route, DEPOT].map((job) =>
                coordinateToSvg(job, WIDTH, HEIGHT, 0.3),
              );

              return (
                <g
                  key={truck.id}
                  style={{ color: `var(--route-${truck.truckNumber})` }}
                >
                  <polyline
                    points={points
                      .map((position) => `${position.x},${position.y}`)
                      .join(" ")}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeOpacity="0.65"
                  />

                  {route.map((job, index) => {
                    const position = coordinateToSvg(job, WIDTH, HEIGHT, 0.3);

                    return (
                      <g
                        key={job.id}
                        tabIndex={0}
                        role="button"
                        aria-label={`View ${job.clientName}`}
                        onClick={() => onJob(job)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") onJob(job);
                        }}
                        onMouseEnter={() =>
                          setHover({
                            job,
                            km: legMetrics(job, route[index - 1] ?? DEPOT).km,
                          })
                        }
                        onMouseLeave={() => setHover(null)}
                        onFocus={() =>
                          setHover({
                            job,
                            km: legMetrics(job, route[index - 1] ?? DEPOT).km,
                          })
                        }
                        onBlur={() => setHover(null)}
                        style={{ cursor: "pointer" }}
                      >
                        <circle
                          cx={position.x}
                          cy={position.y}
                          r="10"
                          fill="currentColor"
                          className="plot-stop"
                        />
                        <text
                          x={position.x}
                          y={position.y + 3.5}
                          textAnchor="middle"
                          className="stop-number"
                        >
                          {index + 1}
                        </text>
                        <title>
                          {job.clientName} · {job.city} ·{" "}
                          {legMetrics(job, route[index - 1] ?? DEPOT).km.toFixed(1)} km leg
                        </title>
                      </g>
                    );
                  })}
                </g>
              );
            })}

            <g>
              <rect
                x={WIDTH / 2 - 13}
                y={HEIGHT / 2 - 13}
                width="26"
                height="26"
                rx="6"
                className="depot-marker"
              />
              <path
                d={`M ${WIDTH / 2 - 7} ${HEIGHT / 2 + 5} v-10 l7 -4 7 4 v10 M ${WIDTH / 2 - 3} ${HEIGHT / 2 + 5} v-7 h6 v7`}
                fill="none"
                className="depot-icon"
                strokeWidth="1.5"
              />
              <text
                x={WIDTH / 2}
                y={HEIGHT / 2 + 32}
                textAnchor="middle"
                className="depot-label"
              >
                CALGARY SE DEPOT
              </text>
            </g>
          </g>
        </svg>

        <div className="plot-tools">
          <button
            className="icon-button"
            aria-label="Zoom in"
            onClick={() => zoom(1.2)}
          >
            <Plus size={17} />
          </button>
          <button
            className="icon-button"
            aria-label="Zoom out"
            onClick={() => zoom(1 / 1.2)}
          >
            <Minus size={17} />
          </button>
          <button
            className="icon-button"
            aria-label="Reset plot"
            onClick={() => setView({ x: 0, y: 0, z: 1 })}
          >
            <LocateFixed size={17} />
          </button>
        </div>

        {hover && (
          <div className="plot-tooltip">
            <strong>{hover.job.clientName}</strong>
            <span>
              {hover.job.city} · {hover.job.type}
            </span>
            <span>{hover.km.toFixed(1)} km from previous stop</span>
          </div>
        )}

        <div className="plot-caption">
          Scroll to zoom · drag to pan · select a stop for details
        </div>
      </div>

      <div className="route-legend">
        {trucks.map((truck) => (
          <span key={truck.id}>
            <i style={{ background: `var(--route-${truck.truckNumber})` }} />
            Truck {String(truck.truckNumber).padStart(2, "0")}
          </span>
        ))}
      </div>
    </div>
  );
}
