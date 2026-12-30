import { describe, expect, it } from "vitest";
import { remoteSeekCommand, supportsRemoteSeek } from "../src/utils/remotePlayback";

describe("external playback controls", () => {
  const position = { time: 30, duration: 100 };

  it("uses the documented relative seek command for each supported player", () => {
    expect(remoteSeekCommand("vidlove", { ...position, delta: -10 })).toEqual({
      message: { type: "SET_TIME", time: 20 }, destination: 20,
    });
    expect(remoteSeekCommand("vidsrc", { ...position, delta: 10 })).toEqual({
      message: { player: true, action: "seek+10" }, destination: 40,
    });
    expect(remoteSeekCommand("vidrift", { ...position, delta: -10 })).toEqual({
      message: { type: "vidrift:skip", seconds: -10 }, destination: 20,
    });
    expect(remoteSeekCommand("vidsrc", { ...position, delta: -10 }).message.action).toBe("seek-10");
  });

  it("builds absolute commands for intro skipping and progress marks", () => {
    expect(remoteSeekCommand("vidlove", { ...position, target: 80 }).message)
      .toEqual({ type: "SET_TIME", time: 80 });
    expect(remoteSeekCommand("vidsrc", { ...position, target: 80 }).message)
      .toEqual({ player: true, action: "seek80" });
    expect(remoteSeekCommand("vidrift", { ...position, target: 80 }).message)
      .toEqual({ type: "vidrift:resume", currentTime: 80 });
  });

  it("clamps destinations and rejects unavailable playback state", () => {
    expect(remoteSeekCommand("vidlove", { ...position, delta: -50 }).destination).toBe(0);
    expect(remoteSeekCommand("vidlove", { ...position, target: 150 }).destination).toBe(100);
    expect(remoteSeekCommand("vidlove", { time: 0, duration: Infinity, delta: 10 })).toBeNull();
    expect(remoteSeekCommand("vidlove", { time: NaN, duration: 100, delta: 10 })).toBeNull();
    expect(supportsRemoteSeek("hianime")).toBe(false);
    expect(remoteSeekCommand("hianime", { ...position, delta: 10 })).toBeNull();
  });
});
