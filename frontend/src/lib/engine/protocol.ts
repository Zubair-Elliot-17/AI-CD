// AI Content Detector - CSC3003S Capstone Project (2025)
// Authors: Meekaaeel Booley, Mubashir Dawood, Zubair Elliot

/** 8-bit ONNX export of fakespot-ai/roberta-base-ai-text-detection-v1. */
export const MODEL_ID = "ZubairElliot17/aicd-roberta-onnx";
/** Pinned so a push to the model repo can't change what visitors run. */
export const MODEL_REVISION = "13899815b807a75861018e05c46f00e743334f57";

export type ToWorker = { type: "load" } | { type: "predict"; id: number; texts: string[] };

export type FromWorker =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready" }
  | { type: "batch"; done: number; total: number }
  | { type: "scores"; id: number; scores: number[] }
  | { type: "error"; id?: number; message: string };
