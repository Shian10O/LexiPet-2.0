import {tUi} from "../services/interfaceLanguage";
import React from "react";
import type { LifeSceneId as SceneId } from "../services/petLifeScenes";
const line = {
  fill: "none",
  stroke: "#a6b2c6",
  strokeWidth: 2.2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};
function Card({
  x = 0,
  y = 0,
  rotate = 0,
}: {
  x?: number;
  y?: number;
  rotate?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <rect
        width="74"
        height="53"
        rx="11"
        fill="url(#paper)"
        stroke="#c6cee1"
      />
      <path d="M14 16H55M14 25H60M14 34H39" {...line} opacity=".6" />
      <path d="M62 0V18L56 14L50 18V0" fill="#eabacc" />
    </g>
  );
}
export default function PetLifeToys({
  id,
  phase,
}: {
  id: SceneId;
  phase: number;
  key?: number;
}) {
  return (
    <svg className="life-toys" viewBox="0 0 640 440" aria-hidden="true">
      <defs>
        <linearGradient id="paper" x2="1" y2="1">
          <stop stopColor="#fffef9" />
          <stop offset="1" stopColor="#e8edf9" />
        </linearGradient>
        <linearGradient id="toy-candy" x2="1" y2="1">
          <stop stopColor="#f0c9dc" />
          <stop offset=".5" stopColor="#cfccf0" />
          <stop offset="1" stopColor="#bce5d9" />
        </linearGradient>
        <radialGradient id="prism-glass">
          <stop stopColor="#fffdf7" />
          <stop offset=".5" stopColor="#e0def6" stopOpacity=".8" />
          <stop offset="1" stopColor="#c7e8e2" stopOpacity=".6" />
        </radialGradient>
        <linearGradient id="life-matte" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fffefb" stopOpacity=".95" />
          <stop offset=".5" stopColor="#e9e3f1" stopOpacity=".8" />
          <stop offset="1" stopColor="#dbe9e7" stopOpacity=".8" />
        </linearGradient>
        <linearGradient id="life-paper" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fffdf8" stopOpacity=".8" />
          <stop offset=".55" stopColor="#eee9f4" stopOpacity=".65" />
          <stop offset="1" stopColor="#dce8ed" stopOpacity=".6" />
        </linearGradient>
        <filter id="life-soften">
          <feGaussianBlur stdDeviation="2" />
        </filter>
      </defs>
      <ellipse
        cx="320"
        cy="377"
        rx="184"
        ry="17"
        fill="#d9dfec"
        opacity=".15"
      />
      <g>
        {id === "seeds" && (
          <g className="soft-findings">
            <path
              className="finding-rest"
              d="M204 377Q299 388 407 373"
              fill="none"
              stroke="#d5d8e4"
              strokeWidth="1"
              opacity={phase === 2 ? 0.5 : 0}
            />
            {[0, 1, 2].map((i) => (
              <g key={i} className={"finding finding-" + i}>
                <ellipse
                  cy="14"
                  rx="15"
                  ry="3"
                  fill="#c8cfdf"
                  opacity=".15"
                  filter="url(#life-soften)"
                />
                <path
                  d="M-12 1C-15-9-2-15 7-8C19 1 7 15-4 11C-10 9-12 6-12 1Z"
                  fill="url(#life-matte)"
                />
                <path
                  d="M-7-3Q-1-8 6-3"
                  fill="none"
                  stroke="#fff"
                  strokeOpacity=".65"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
                <circle
                  cx="1"
                  cy="1"
                  r="2.2"
                  fill={["#cfbdd6", "#c1d5d2", "#d5cbdc"][i]}
                  opacity=".65"
                />
              </g>
            ))}
          </g>
        )}
        {id === "scarf" && (
          <g className="unfolding-page">
            <ellipse
              cx="352"
              cy="383"
              rx={phase === 1 ? 119 : 77}
              ry="4"
              fill="#d5d7e3"
              opacity=".13"
              filter="url(#life-soften)"
            />
            <path
              className="page-leaf"
              d={
                phase === 0
                  ? "M418 349Q440 338 461 348L475 368Q451 357 429 369Z"
                  : phase === 1
                    ? "M217 357Q248 348 279 357T343 358T405 355Q436 346 459 353L470 373Q439 366 410 376T346 378T282 377T229 377Z"
                    : "M331 367Q359 347 390 359Q418 372 439 355L459 366Q437 387 409 377Q373 365 348 384Z"
              }
              fill="url(#life-paper)"
              stroke="#c9c8d9"
              strokeOpacity=".35"
              strokeWidth=".85"
            />
            <path
              className="page-folds"
              d={
                phase === 1
                  ? "M274 357L282 377M338 358L346 378M400 356L409 376"
                  : "M434 348Q416 355 431 365Q441 370 451 363"
              }
              fill="none"
              stroke="#bfc4d3"
              strokeOpacity=".35"
              strokeWidth="1"
            />
            <path
              className="paper-edge"
              d={
                phase === 1
                  ? "M230 361Q252 356 270 361M291 362Q314 359 331 362M356 362Q379 358 394 360"
                  : "M432 352Q443 348 452 352"
              }
              fill="none"
              stroke="#c7c8d9"
              strokeOpacity=".45"
              strokeWidth="1"
              strokeLinecap="round"
            />
          </g>
        )}
        {(id === "knot" || id === "unwind") && (
          <>
            <g className="yarn">
              <ellipse
                cx="445"
                cy="342"
                rx="36"
                ry="30"
                fill="url(#toy-candy)"
                opacity={id === "unwind" && phase === 2 ? 0.22 : 1}
              />
              <path
                d="M417 328Q472 311 467 350Q425 377 421 337Q456 308 473 340Q456 369 416 350Q452 318 471 348"
                {...line}
                stroke="#b2a9ce"
                opacity={id === "unwind" && phase === 2 ? 0.1 : 0.9}
              />
            </g>
            <path
              className="thread"
              d={
                id === "unwind" && phase > 0
                  ? "M423 342C385 359 378 302 343 323S284 358 242 335"
                  : "M423 342C382 394 359 299 393 312S367 365 344 337Q324 321 310 339"
              }
              {...line}
              stroke="#bca9cb"
              strokeWidth="4"
            />
            {id === "unwind" && phase === 2 && (
              <g className="saved-bow" transform="translate(358 325)">
                <path
                  d="M0 0C-61-40-53 45 0 0C58-39 58 39 0 0"
                  fill="#e7d0e6"
                  stroke="#bfafce"
                />
                <circle r="8" fill="#d0c6e6" />
                <path
                  d="M-3 6L-20 32M4 6L19 29"
                  stroke="#cfbddd"
                  strokeWidth="11"
                />
              </g>
            )}
            {id === "unwind" && (
              <path
                className="sigh"
                d="M399 262Q416 250 430 258M407 272Q426 266 436 276"
                {...line}
                stroke="#bccfd7"
              />
            )}
          </>
        )}
        {id === "friend" && (
          <>
            <g className="friend-card">
              <Card />
              <path
                d="M8 44Q21 34 26 52"
                fill="none"
                stroke="#d7c5d7"
                strokeDasharray="2 3"
              />
            </g>
            <g className="familiar-heart">
              <text x="414" y="238" fill="#daa9bd" fontSize="22">
                ♡
              </text>
            </g>
          </>
        )}
        {id === "boat" && (
          <>
            <path
              d="M178 355Q313 398 470 346"
              fill="none"
              stroke="#d4e5e6"
              strokeWidth="3"
              strokeDasharray="3 9"
            />
            {[tUi("Words"), "Typing", tUi("Rewrite")].map((s, i) => (
              <g key={s}>
                <circle
                  cx={188 + i * 126}
                  cy={365 + (i === 1 ? 18 : 0)}
                  r="4"
                  fill="#c5cfe2"
                />
                <text
                  x={188 + i * 126}
                  y={396 + (i === 1 ? 14 : 0)}
                  textAnchor="middle"
                  fill="#9aa8ba"
                  fontSize="11"
                >
                  {s}
                </text>
              </g>
            ))}
            <g className="paper-boat">
              <path d="M-43 0H43L26 22H-26Z" fill="#d2cceb" stroke="#bbb4d4" />
              <path d="M-30 0L0-35L29 0Z" fill="#f7eff8" stroke="#cfc5df" />
              <path d="M0-35L0 0L13-7Z" fill="#e5ddf1" />
            </g>
          </>
        )}
        {id === "fort" && (
          <g
            className="fort-house"
            data-external-card-house
            transform="translate(90 329) scale(.54)"
          >
            <ellipse
              cx="72"
              cy="100"
              rx="78"
              ry="5"
              fill="#d8d5e7"
              opacity=".15"
            />
            <g className="fort-left">
              <Card x={8} y={43} rotate={-3} />
            </g>
            <g className="fort-right">
              <Card x={64} y={43} rotate={3} />
            </g>
            <g className="fort-roof">
              <path
                d="M0 48L71 0L143 48L136 58L71 15L7 58Z"
                fill="url(#paper)"
                stroke="#c9c6df"
              />
              <path
                d="M18 43L59 16M24 49L57 27M85 20L124 46M87 30L116 49"
                stroke="#c9cee0"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path d="M101 23L111 30L105 39L102 33L96 33Z" fill="#e8b8cc" />
            </g>
          </g>
        )}
        {id === "prism" && (
          <>
            <g className="prism-light">
              <circle r="24" fill="url(#prism-glass)" stroke="#d0dfeb" />
              <ellipse
                cx="-7"
                cy="-8"
                rx="8"
                ry="5"
                fill="white"
                opacity=".9"
              />
              <path d="M-7 7L0-6L9 6Z" fill="url(#toy-candy)" opacity=".7" />
            </g>
            <path
              className="refraction"
              d="M384 300L434 237L465 308Z"
              fill="url(#toy-candy)"
              opacity=".2"
            />
          </>
        )}
        {id === "pinwheel" && (
          <g className="paper-windmill">
            <path
              d="M447 317L448 373"
              stroke="#c5c7d7"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <g transform="translate(447 305)">
              <g className="windmill-petals">
                {[0, 90, 180, 270].map((angle, i) => (
                  <path
                    key={angle}
                    transform={"rotate(" + angle + ")"}
                    d="M0 0L-4-27Q13-30 24-21L11-5Z"
                    fill={["#f5e6ed", "#e7e5f4", "#e3eeea", "#f4ecdd"][i]}
                    stroke="#c9c7d7"
                    strokeOpacity=".4"
                    strokeWidth=".8"
                  />
                ))}
              </g>
              <circle r="3" fill="#d1c6db" />
            </g>
            <path
              className="tiny-breeze"
              d="M376 312Q397 303 419 307M388 320Q407 315 426 316"
              fill="none"
              stroke="#cbd9df"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </g>
        )}
        {id === "balance" && (
          <g className="balancing-pebbles">
            <ellipse
              cx="432"
              cy="383"
              rx="43"
              ry="5"
              fill="#c9cedc"
              opacity=".13"
              filter="url(#life-soften)"
            />
            <path
              d="M403 369Q406 353 429 355Q451 354 457 367Q455 380 429 380Q407 380 403 369Z"
              fill="url(#life-matte)"
            />
            <g className="pebble-stack">
              <path
                d="M411 349Q415 336 434 339Q452 338 454 350Q448 361 429 360Q414 360 411 349Z"
                fill="url(#life-matte)"
              />
              <path
                d="M417 330Q417 317 433 318Q449 318 451 328Q447 339 433 338Q420 339 417 330Z"
                fill="url(#life-paper)"
              />
            </g>
          </g>
        )}
        {id === "mend" && (
          <g className="mending-card">
            <Card x={398} y={328} rotate={-9} />
            <path
              className="corner-patch"
              d="M404 327L426 324L430 342L408 345Z"
              fill="#f2dfe9"
              fillOpacity=".75"
              stroke="#fff"
              strokeOpacity=".5"
            />
            <path
              className="mend-touch"
              d="M410 336L423 334"
              stroke="white"
              strokeOpacity=".7"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </g>
        )}
        {id === "drift" && (
          <g>
            <g className="wandering-speck">
              <circle r="5" fill="#e2d9ec" opacity=".6" />
              <circle cy="-1" r="2" fill="#fff" />
            </g>
            <path
              className="speck-breeze"
              d="M343 323Q362 313 381 320M349 331Q371 325 386 332"
              fill="none"
              stroke="#c9d8de"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </g>
        )}
        {id === "return" && (
          <g className="little-present">
            <path
              d="M0-26L8-8L28-7L13 6L18 27L0 16L-18 27L-13 6L-28-7L-8-8Z"
              fill="#f5dfbb"
              stroke="#dbcbb6"
            />
            <path d="M-8-4Q0 2 9-4" {...line} />
            <path
              d="M0 17Q-13 43 16 54"
              fill="none"
              stroke="#d6c6d9"
              strokeWidth="3"
            />
          </g>
        )}
        {id === "pearl" && (
          <>
            <g className="candy-pearl">
              <path
                d="M-25 13C-31-1-15-10-10-15C-6-19-4-27 4-25C10-17 12-11 20-6C38 9 27 28 0 28C-17 28-28 23-25 13Z"
                fill="url(#toy-candy)"
                stroke="#ffffffa0"
              />
              <path
                d="M-13 9Q0-2 13 9M-10 17Q3 8 16 17"
                fill="none"
                stroke="#ffffff9f"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </g>
            <path className="sigh" d="M401 265Q423 251 437 266" {...line} />
          </>
        )}
      </g>
    </svg>
  );
}
