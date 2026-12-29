export function peer() {
  return new RTCPeerConnection({
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
  });
}
export async function gather(pc, desc) {
  await pc.setLocalDescription(desc);
  if (pc.iceGatheringState !== "complete")
    await new Promise((resolve) => {
      const t = setTimeout(resolve, 3500);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === "complete") {
          clearTimeout(t);
          resolve();
        }
      };
    });
  return pc.localDescription.toJSON();
}
