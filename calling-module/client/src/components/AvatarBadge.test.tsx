import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AvatarBadge } from "./AvatarBadge";

describe("AvatarBadge", () => {
  it("keeps the incoming-call pulse circular around the avatar", () => {
    const markup = renderToStaticMarkup(
      <AvatarBadge name="Caller" avatarUrl="https://example.test/avatar.png" size="xl" pulse />
    );

    expect(markup).toContain("ring-pulse rounded-full");
    expect(markup).toContain("rounded-full object-cover");
  });
});
