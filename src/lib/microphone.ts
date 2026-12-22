export function microphoneConstraints(deviceId: string): MediaStreamConstraints {
  return { audio: deviceId === 'default' ? true : { deviceId: { exact: deviceId } } };
}

export function setMicrophoneMonitoring(gain: Pick<AudioParam, 'value'>, enabled: boolean) {
  gain.value = enabled ? 0.25 : 0;
}
