// La API que VS Code pone en sus webviews (solo se puede pedir una vez).
declare function acquireVsCodeApi(): {
  postMessage(message: unknown): void;
  getState(): unknown;
  setState(state: unknown): void;
};
