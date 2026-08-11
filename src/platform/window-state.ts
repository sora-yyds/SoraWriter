export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PersistedWindowState extends WindowBounds {
  maximized: boolean;
}

export interface WindowPlacement {
  bounds: WindowBounds;
  maximized: boolean;
}

const minimumWidth = 900;
const minimumHeight = 600;
const minimumVisibleSize = 100;

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value));

const intersectionArea = (left: WindowBounds, right: WindowBounds): number => {
  const width = Math.max(0, Math.min(left.x + left.width, right.x + right.width) - Math.max(left.x, right.x));
  const height = Math.max(0, Math.min(left.y + left.height, right.y + right.height) - Math.max(left.y, right.y));
  return width * height;
};

export function defaultWindowBounds(workArea: WindowBounds): WindowBounds {
  const width = Math.min(workArea.width, Math.max(minimumWidth, Math.round(workArea.width * 0.7)));
  const height = Math.min(workArea.height, Math.max(minimumHeight, Math.round(workArea.height * 0.7)));
  return {
    x: workArea.x + Math.round((workArea.width - width) / 2),
    y: workArea.y + Math.round((workArea.height - height) / 2),
    width,
    height,
  };
}

export function resolveWindowPlacement(
  workAreas: WindowBounds[],
  savedState?: PersistedWindowState,
): WindowPlacement {
  const primaryWorkArea = workAreas[0] ?? { x: 0, y: 0, width: 1280, height: 800 };
  if (!savedState) return { bounds: defaultWindowBounds(primaryWorkArea), maximized: false };

  const rankedWorkAreas = workAreas
    .map((workArea) => ({ workArea, area: intersectionArea(savedState, workArea) }))
    .sort((left, right) => right.area - left.area);
  const selected = rankedWorkAreas[0];
  if (!selected || selected.area < minimumVisibleSize * minimumVisibleSize) {
    return { bounds: defaultWindowBounds(primaryWorkArea), maximized: false };
  }

  const width = Math.min(selected.workArea.width, Math.max(minimumWidth, Math.round(savedState.width)));
  const height = Math.min(selected.workArea.height, Math.max(minimumHeight, Math.round(savedState.height)));
  return {
    bounds: {
      x: clamp(Math.round(savedState.x), selected.workArea.x, selected.workArea.x + selected.workArea.width - width),
      y: clamp(Math.round(savedState.y), selected.workArea.y, selected.workArea.y + selected.workArea.height - height),
      width,
      height,
    },
    maximized: savedState.maximized,
  };
}
