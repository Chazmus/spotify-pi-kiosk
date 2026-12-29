import { useCallback, useEffect, useRef, useState } from "react";
import { ListMusic, ListOrdered, QrCode } from "lucide-react";
import { BlendImage } from "../../components/BlendImage.jsx";
import { IconButton } from "../../components/IconButton.jsx";
import { api } from "../../lib/api.js";
import { demoQueue } from "../../lib/demoData.js";
import { artists, contextName, readableType } from "../../lib/format.js";
import { normalizeQueueEntries, shouldShowUpNext } from "../../lib/playerState.js";
import { DeviceConnectHint } from "./DeviceConnectHint.jsx";
import { QueueDrawer } from "./QueueDrawer.jsx";
import { TransportControls } from "./TransportControls.jsx";
import { UpNextCue } from "./UpNextCue.jsx";
import { VolumeStrip } from "./VolumeStrip.jsx";
import "./NowPlaying.css";

const DEVICE_HINT_INITIAL_MS = 10000;
const DEVICE_HINT_VISIBLE_MS = 14000;

export function NowPlaying({
  item,
  image,
  player,
  progress,
  isDemo,
  isPlaying,
  focused,
  deviceName,
  deviceHintEnabled,
  deviceHintIntervalMs,
  guestEnabled,
  guestQrOpen,
  queueRefreshTick,
  radioEnabled,
  radioLoading,
  onOpenGuestQr,
  onStartRadio,
  onCommand,
  onPlayTrack,
  onToggleSaved,
  onLibrary
}) {
  const duration = item?.duration_ms || 0;
  const repeat = player?.repeat_state || "off";
  const contextLabel = contextName(player, item);
  const remoteVolume = player?.device?.volume_percent ?? 50;
  const [volumeVisible, setVolumeVisible] = useState(true);
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueItems, setQueueItems] = useState([]);
  const [deviceHintVisible, setDeviceHintVisible] = useState(false);
  const volumeTimer = useRef(null);
  const focusActive = Boolean(focused && !queueOpen && !guestQrOpen);
  const nextTrack = queueItems[0] || null;
  const upNextVisible = shouldShowUpNext({
    focusActive,
    isPlaying,
    repeat,
    deviceHintVisible,
    nextTrack,
    duration,
    progress
  });

  useEffect(() => {
    if (!focusActive || !deviceHintEnabled) {
      setDeviceHintVisible(false);
      return undefined;
    }
    let hideTimer;
    const showHint = () => {
      setDeviceHintVisible(true);
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => setDeviceHintVisible(false), DEVICE_HINT_VISIBLE_MS);
    };
    const initial = setTimeout(showHint, DEVICE_HINT_INITIAL_MS);
    const interval = setInterval(showHint, deviceHintIntervalMs);
    return () => {
      clearTimeout(initial);
      clearTimeout(hideTimer);
      clearInterval(interval);
    };
  }, [deviceHintEnabled, deviceHintIntervalMs, focusActive]);

  const showVolume = useCallback(() => {
    setVolumeVisible(true);
    if (volumeTimer.current) clearTimeout(volumeTimer.current);
    volumeTimer.current = setTimeout(() => setVolumeVisible(false), 3500);
  }, []);

  useEffect(() => {
    showVolume();
    return () => {
      if (volumeTimer.current) clearTimeout(volumeTimer.current);
    };
  }, [showVolume]);

  const refreshQueue = useCallback(async () => {
    if (isDemo) {
      setQueueItems(demoQueue(item?.id));
      return;
    }
    try {
      const data = await api("/api/player/queue");
      setQueueItems(normalizeQueueEntries(data, item?.id));
    } catch (_error) {
      setQueueItems([]);
    }
  }, [isDemo, item?.id]);

  useEffect(() => {
    refreshQueue();
    const interval = setInterval(refreshQueue, isPlaying ? 5000 : 12000);
    return () => clearInterval(interval);
  }, [refreshQueue, isPlaying, item?.id]);

  useEffect(() => {
    if (queueOpen) refreshQueue();
  }, [queueOpen, refreshQueue]);

  useEffect(() => {
    if (queueRefreshTick > 0) refreshQueue();
  }, [queueRefreshTick, refreshQueue]);

  const playQueueTrack = useCallback((track) => {
    if (!track?.uri) return;
    setQueueOpen(false);
    onPlayTrack(track);
  }, [onPlayTrack]);

  const handleCommitVolume = useCallback((percent) => {
    onCommand("/api/player/volume", { percent });
  }, [onCommand]);

  return (
    <section
      className={`nowPlaying ${focusActive ? "is-focused" : ""}`}
      onPointerMove={showVolume}
      onPointerDown={showVolume}
    >
      <VolumeStrip
        remoteVolume={remoteVolume}
        visible={volumeVisible}
        onActivity={showVolume}
        onCommitVolume={handleCommitVolume}
      />

      <div className="nowHeader">
        <IconButton
          variant="glass"
          size="sm"
          onClick={onLibrary}
          title="Library"
          aria-label="Library"
        >
          <ListMusic size={18} />
        </IconButton>
        <div className="nowContext">
          <p>Playing from {contextLabel.type}</p>
          <strong title={contextLabel.name}>{contextLabel.name}</strong>
        </div>
        <div className="nowHeaderActions">
          {guestEnabled ? (
            <IconButton
              variant="glass"
              size="sm"
              active={guestQrOpen}
              onClick={onOpenGuestQr}
              title="Guest Queue"
              aria-label="Guest Queue"
            >
              <QrCode size={18} />
            </IconButton>
          ) : null}
          <IconButton
            variant="glass"
            size="sm"
            active={queueOpen}
            onClick={() => setQueueOpen((open) => !open)}
            title="Queue"
            aria-label="Queue"
            aria-expanded={queueOpen}
          >
            <ListOrdered size={18} />
          </IconButton>
        </div>
      </div>

      <div className="nowHero">
        <div className="nowHeroInner">
          {image ? (
            <BlendImage
              className="cover"
              imageKey={item?.id || image.url}
              src={image.url}
              alt={item?.name || ""}
            />
          ) : (
            <div className="cover emptyCover" />
          )}
          <div className="nowTrackInfo" key={item?.id || item?.name}>
            <h1 title={item?.name}>{item?.name}</h1>
            <p title={artists(item)}>{artists(item)}</p>
            <small title={item?.album?.name || readableType(item)}>
              {item?.album?.name || readableType(item)}
            </small>
            {item?.requestedBy ? (
              <span className="requestedByBadge">
                Requested by {item.requestedBy}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <QueueDrawer
        open={queueOpen}
        items={queueItems}
        onClose={() => setQueueOpen(false)}
        onPlayTrack={playQueueTrack}
      />

      <DeviceConnectHint
        deviceName={deviceName}
        visible={focusActive && deviceHintVisible}
      />

      <UpNextCue track={nextTrack} visible={upNextVisible} />

      <TransportControls
        item={item}
        player={player}
        progress={progress}
        duration={duration}
        radioEnabled={radioEnabled}
        radioLoading={radioLoading}
        onStartRadio={onStartRadio}
        onCommand={onCommand}
        onToggleSaved={onToggleSaved}
      />
    </section>
  );
}
