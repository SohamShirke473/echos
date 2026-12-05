import { describe, expect, test } from "bun:test";
import {
  artifactFromToolPart,
  getArtifactPreviewKind,
  getChatArtifacts,
} from "./chat-artifacts.ts";

function toolPart(type, output) {
  return {
    type,
    state: "output-available",
    toolCallId: `call-${type}`,
    input: {},
    output,
  };
}

function output(artifactId, filename, contentType) {
  return {
    success: true,
    artifactId,
    filename,
    contentType,
    size: 1024,
    url: "https://untrusted.example/file",
  };
}

describe("chat artifacts", () => {
  test("derives same-origin artifact URLs and accepts a converted PPTX preview", () => {
    const artifact = artifactFromToolPart(
      toolPart("tool-sandbox_publish_file", {
        ...output(
          "pptx/one",
          "Quarterly plan.pptx",
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        ),
        preview: output("pdf-two", "Quarterly plan.pdf", "application/pdf"),
      }),
    );

    expect(artifact).toMatchObject({
      id: "pptx/one",
      filename: "Quarterly plan.pptx",
      url: "/api/artifacts/pptx%2Fone",
      preview: {
        id: "pdf-two",
        contentType: "application/pdf",
        url: "/api/artifacts/pdf-two",
      },
    });
    if (!artifact) throw new Error("Expected a parsed artifact");
    expect(getArtifactPreviewKind(artifact)).toBe("pdf");
  });

  test("supports the planned preview formats and downloads unsupported originals", () => {
    const files = [
      ["pdf", "application/pdf", "pdf"],
      ["image", "image/png", "image"],
      ["markdown", "text/markdown", "markdown"],
      ["text", "text/plain", "text"],
      [
        "presentation",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "download",
      ],
      ["html", "text/html", "download"],
    ];

    for (const [id, contentType, expected] of files) {
      const artifact = artifactFromToolPart(
        toolPart(
          "tool-sandbox_publish_file",
          output(id, `${id}.file`, contentType),
        ),
      );
      if (!artifact) throw new Error(`Expected ${id} to parse as an artifact`);
      expect(getArtifactPreviewKind(artifact)).toBe(expected);
    }
  });

  test("does not expose model-only screen captures or arbitrary tool output", () => {
    expect(
      artifactFromToolPart(
        toolPart(
          "tool-sandbox_view_screen",
          output("private", "screen.jpg", "image/jpeg"),
        ),
      ),
    ).toBeNull();
    expect(
      artifactFromToolPart(
        toolPart("tool-sandbox_publish_file", {
          ...output("bad", "bad.txt", "text/plain"),
          success: false,
        }),
      ),
    ).toBeNull();
  });

  test("deduplicates artifact references while preserving message order", () => {
    const first = toolPart(
      "tool-sandbox_publish_file",
      output("artifact-1", "one.md", "text/markdown"),
    );
    const duplicate = toolPart(
      "tool-sandbox_capture_screenshot",
      output("artifact-1", "one.md", "text/markdown"),
    );
    const second = toolPart(
      "tool-sandbox_capture_screenshot",
      output("artifact-2", "two.png", "image/png"),
    );
    const message = {
      id: "assistant",
      role: "assistant",
      parts: [first, duplicate, second],
    };

    expect(getChatArtifacts([message]).map((artifact) => artifact.id)).toEqual([
      "artifact-1",
      "artifact-2",
    ]);
  });
});
