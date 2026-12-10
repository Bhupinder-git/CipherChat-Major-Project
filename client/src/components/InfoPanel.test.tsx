import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ConversationSummary, PublicUser } from "@cipherchat/shared";
import { InfoPanel } from "./InfoPanel";

const user = (id: string, username: string): PublicUser => ({ id, username });

describe("InfoPanel group administration", () => {
  it("shows group About text and admin controls to promoted admins", () => {
    const currentUser = user("admin-1", "Admin");
    const conversation: ConversationSummary = {
      id: "group-1",
      type: "group",
      name: "Team",
      description: "A place for project updates",
      participant: user("owner-1", "Owner"),
      participants: [user("owner-1", "Owner"), currentUser, user("member-1", "Member")],
      creatorId: "owner-1",
      adminIds: ["owner-1", "admin-1"],
      updatedAt: new Date(0).toISOString(),
    };
    const markup = renderToStaticMarkup(
      <InfoPanel
        conversation={conversation}
        currentUser={currentUser}
        onlineUserIds={new Set()}
        open
        onClose={() => undefined}
        onCreateGroup={() => undefined}
        onOpenSettings={() => undefined}
        onConversationUpdated={async () => undefined}
        onConversationRemoved={() => undefined}
        onClearMessages={() => undefined}
      />
    );

    expect(markup).toContain("About");
    expect(markup).toContain("A place for project updates");
    expect(markup).toContain("Edit group settings");
    expect(markup).toContain('aria-label="Make Member admin"');
    expect(markup).toContain("Owner");
  });

  it("shows a direct contact's bio and simple online presence", () => {
    const currentUser = user("self-1", "Me");
    const participant = { ...user("friend-1", "Friend"), bio: "Always exploring" };
    const conversation: ConversationSummary = {
      id: "direct-1",
      type: "direct",
      participant,
      participants: [currentUser, participant],
      updatedAt: new Date(0).toISOString(),
    };
    const markup = renderToStaticMarkup(
      <InfoPanel
        conversation={conversation}
        currentUser={currentUser}
        onlineUserIds={new Set([participant.id])}
        open
        onClose={() => undefined}
        onCreateGroup={() => undefined}
        onOpenSettings={() => undefined}
        onConversationUpdated={async () => undefined}
        onConversationRemoved={() => undefined}
        onClearMessages={() => undefined}
      />
    );

    expect(markup).toContain(">Online</p>");
    expect(markup).toContain("Always exploring");
  });
});
