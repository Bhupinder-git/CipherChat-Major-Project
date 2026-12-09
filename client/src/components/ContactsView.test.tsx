import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ContactsView } from "./ContactsView";

describe("ContactsView", () => {
  it("renders a responsive contacts page with an accessible people search", () => {
    const markup = renderToStaticMarkup(<ContactsView onOpenUser={() => undefined} />);

    expect(markup).toContain('aria-label="Contacts"');
    expect(markup).toContain(">Contacts</h1>");
    expect(markup).toContain('aria-label="Search people to add to contacts"');
    expect(markup).toContain("Saved contacts");
    expect(markup).toContain("Find people, save contacts, and start a conversation.");
    expect(markup).toContain('aria-label="Your status"');
    expect(markup).toContain('aria-label="Add an image or video to your status"');
    expect(markup).toContain("p-space-4 sm:p-space-6");
  });
});
