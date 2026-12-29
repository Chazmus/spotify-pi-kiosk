import { Speaker } from "lucide-react";
import "./DeviceConnectHint.css";

export function DeviceConnectHint({ deviceName, visible }) {
  return (
    <div
      className={`deviceHint ${visible ? "is-visible" : ""}`}
      role="status"
      aria-live="polite"
      aria-hidden={!visible}
    >
      <div className="deviceHintScreen">
        <div className="deviceHintMark">
          <Speaker size={40} strokeWidth={1.25} />
        </div>
        <p className="deviceHintEyebrow">Spotify Connect</p>
        <h1 className="deviceHintTitle">Connect from the Spotify app</h1>
        <p className="deviceHintDevice">
          <span>Device</span>
          <strong>{deviceName}</strong>
        </p>
        <ul className="deviceHintSteps">
          <li>
            <span className="deviceHintStepNum">1</span>
            <span className="deviceHintStepText">
              Open Spotify on your phone or computer
            </span>
          </li>
          <li>
            <span className="deviceHintStepNum">2</span>
            <span className="deviceHintStepText">
              Tap the speaker icon at the bottom of the player
            </span>
          </li>
          <li>
            <span className="deviceHintStepNum">3</span>
            <span className="deviceHintStepText">
              Choose <em>{deviceName}</em> to play here
            </span>
          </li>
        </ul>
      </div>
    </div>
  );
}
