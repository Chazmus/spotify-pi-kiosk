import { X } from "lucide-react";
import { IconButton } from "../../components/IconButton.jsx";
import { Overlay } from "../../components/Overlay.jsx";
import "./GuestQrOverlay.css";

export function GuestQrOverlay({ url, deviceName, onClose }) {
  return (
    <Overlay
      open
      layer="modal"
      align="center"
      label="Add to Queue"
      backdropLabel="Close Guest Queue"
      className="guestQrOverlay"
      onClose={onClose}
    >
      <div className="guestQrCard">
        <IconButton
          variant="glass"
          size="sm"
          round
          className="guestQrClose"
          aria-label="Close"
          title="Close"
          onClick={onClose}
        >
          <X size={18} />
        </IconButton>
        <p className="guestQrEyebrow">Guest Queue</p>
        <h2>Add to Queue</h2>
        <p className="guestQrCopy">
          Scan on home Wi-Fi to add songs to {deviceName}
        </p>
        <div className="guestQrFrame">
          <img src="/api/guest/qr.svg" alt="QR code to open Guest Queue" />
        </div>
        {url ? <code className="guestQrUrl">{url}</code> : null}
      </div>
    </Overlay>
  );
}
