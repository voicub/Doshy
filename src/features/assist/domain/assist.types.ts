export const ASSIST_TYPES = {
  Client: Symbol.for('AssistClient'), // browser: the HTTP client of /api/ha/assist and /api/ha/assist/agents
  Voice: Symbol.for('AssistVoice'), // browser: the speech recogniser and speech output of the device
  Gateway: Symbol.for('AssistGateway'), // server: Home Assistant conversation/process and the agent list
  UseCase: Symbol.for('AssistUseCase'), // server: what the two routes do
  SocketFactory: Symbol.for('AssistSocketFactory'), // server: the WebSocket class the agent list goes through
  Clock: Symbol.for('AssistClock'), // server: the time the token bucket runs on
};
