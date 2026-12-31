// Exercise the real event bindings, coordinate mapping and HID serializers.
// The remote endpoint is a recorder so the test never contacts a KVM.
import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { useRTCStore, useSettingsStore, useVideoStore } from "../src/hooks/stores";
import { doRpcHidHandshake } from "../src/hooks/useHidRpc";
import { HID_RPC_VERSION } from "../src/hooks/hidRpc";
import { useMouseEvents } from "../src/layout/core/desktop/hooks/useMouseEvents";
import { DragLockButton } from "../src/layout/core/desktop/DragLockButton";
import { usePointerLock } from "../src/layout/core/desktop/hooks/usePointerLock";
import { useTouchZoom } from "../src/layout/core/desktop/hooks/useTouchZoom";

const query = new URLSearchParams(location.search);
const mode = query.get("mode") ?? "absolute";
const packets: number[][] = [];
const rpc: unknown[] = [];
Object.assign(window, { packets, rpc });
function channel<T>(send: (value: T) => void) {
  return Object.assign(new EventTarget(), {
    readyState: "open",
    send,
  }) as unknown as RTCDataChannel;
}

// Include a real SCTP data channel test with an in-browser peer. The peer
// acknowledges the version but never interprets or modifies input reports.
async function loopback() {
  const client = new RTCPeerConnection({ iceServers: [] });
  const peer = new RTCPeerConnection({ iceServers: [] });
  client.onicecandidate = ({ candidate }) => {
    if (candidate) void peer.addIceCandidate(candidate);
  };
  peer.onicecandidate = ({ candidate }) => {
    if (candidate) void client.addIceCandidate(candidate);
  };
  peer.ondatachannel = ({ channel }) => {
    channel.binaryType = "arraybuffer";
    channel.onmessage = ({ data }) => {
      const packet = new Uint8Array(data);
      if (packet[0] === 1 && packet[1] === 2) channel.send(new Uint8Array([1, 2]));
      else packets.push(Array.from(packet));
    };
  };
  const data = client.createDataChannel("hidrpc");
  data.binaryType = "arraybuffer";
  const ready = new Promise<void>(resolve => {
    doRpcHidHandshake(data, version => {
      if (version !== null) resolve();
    });
  });
  await client.setLocalDescription(await client.createOffer());
  await peer.setRemoteDescription(client.localDescription!);
  await peer.setLocalDescription(await peer.createAnswer());
  await client.setRemoteDescription(peer.localDescription!);
  await ready;
  return data;
}

const hid = query.has("rtc")
  ? await loopback()
  : channel<Uint8Array>(bytes => packets.push(Array.from(bytes)));
useRTCStore.setState({
  peerConnectionState: "connected",
  rpcHidProtocolVersion: query.has("legacy") ? null : HID_RPC_VERSION,
  rpcHidChannel: hid,
  rpcDataChannel: channel<string>(json => rpc.push(JSON.parse(json))),
});
useSettingsStore.setState({ mouseMode: mode });
useVideoStore.getState().setSize(1600, 900);
localStorage.setItem(
  "videoViewState",
  JSON.stringify({ scale: Number(query.get("scale") ?? 1) }),
);

function Surface() {
  const container = useRef<HTMLDivElement>(null!);
  const video = useRef<HTMLVideoElement>(null!);
  const wheel = useRef<(y: number, x: number) => void>(() => {});
  const zoom = useTouchZoom(container, !query.has("scroll"), (y, x) =>
    wheel.current(y, x),
  );
  const mouse = useMouseEvents(video, usePointerLock(video), zoom);
  wheel.current = mouse.sendWheelReport;
  useEffect(() => {
    const cleanup = mouse.setupMouseEvents();
    document.body.dataset.ready = "yes";
    return cleanup;
  }, [mouse.setupMouseEvents]);

  return (
    <>
      <div
        ref={container}
        id="surface"
        style={{
          transform: `translate(${zoom.mobileTx}px, ${zoom.mobileTy}px) scale(${zoom.mobileScale})`,
        }}
      >
        <video ref={video} />
      </div>
      <div style={{ position: "fixed", top: 0, left: 0 }}>
        {mouse.dragLock && <DragLockButton lock={mouse.dragLock} />}
      </div>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Surface />);
