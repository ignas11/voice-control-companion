export function microphoneConstraints(deviceId: string): MediaStreamConstraints {
  return { audio: deviceId === 'default' ? true : { deviceId: { exact: deviceId } } };
}
