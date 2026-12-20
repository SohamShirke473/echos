export type UiGenerationVariant =
  | "ui"
  | "generation"
  | "text"
  | "small-text"
  | "image"
  | "auto"
  | "transform"
  | "scan"
  | "analyze";

export type UiGenerationMode = "skeleton" | "skeleton-texts";

export interface UiGenerationOptions {
  variant?: UiGenerationVariant;
  mode?: UiGenerationMode;
  duration?: number;
  delay?: number;
  steps?: string[];
  done?: string;
  title?: string;
  maxParts?: number;
  keys?: number;
  fadeBy?: "character" | "word" | "gradient";
  particles?: boolean;
  onDone?: (el: HTMLElement) => void;
}

export interface UiGenerationRun {
  finished: Promise<void>;
  cancel: () => void;
  element: HTMLElement;
}

export declare function generate(
  element: HTMLElement,
  options?: UiGenerationOptions,
): UiGenerationRun;

export declare function scan(
  element: HTMLElement,
  options?: Omit<UiGenerationOptions, "variant">,
): UiGenerationRun;

export declare function analyze(
  element: HTMLElement,
  options?: Omit<UiGenerationOptions, "variant">,
): UiGenerationRun;

export declare function auto(): void;
