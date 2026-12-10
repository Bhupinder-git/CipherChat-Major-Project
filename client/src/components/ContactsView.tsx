import React, { useEffect, useState } from "react";
import { Check, Image, LoaderCircle, MessageCircle, Search, Send, UserMinus, UserPlus, Users, X } from "lucide-react";
import type { PublicUser, StatusUpdateDto } from "@cipherchat/shared";
import toast from "react-hot-toast";
import { Avatar } from "./Avatar";
import { api, apiError, resolveAttachmentUrl } from "../lib/api";

export function ContactsView({ onOpenUser }: { onOpenUser: (user: PublicUser) => void }) {
  const [contacts, setContacts] = useState<PublicUser[]>([]);
  const [statuses, setStatuses] = useState<StatusUpdateDto[]>([]);
  const [statusText, setStatusText] = useState("");
  const [statusMedia, setStatusMedia] = useState<File | null>(null);
  const [statusMediaPreview, setStatusMediaPreview] = useState("");
  const [results, setResults] = useState<PublicUser[]>([]);
  const [query, setQuery] = useState("");
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [loadingSearch, setLoadingSearch] = useState(false);
  const [busyContactId, setBusyContactId] = useState<string | null>(null);
  const [contactError, setContactError] = useState("");
  const [searchError, setSearchError] = useState("");
  const [statusError, setStatusError] = useState("");
  const [statusBusy, setStatusBusy] = useState(false);

  useEffect(() => {
    if (!statusMedia) {
      setStatusMediaPreview("");
      return;
    }
    const previewUrl = URL.createObjectURL(statusMedia);
    setStatusMediaPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [statusMedia]);

  useEffect(() => {
    let active = true;
    api
      .get("/contacts")
      .then((response) => {
        if (active) setContacts(response.data.contacts ?? []);
      })
      .catch((error) => {
        if (active) setContactError(apiError(error));
      })
      .finally(() => {
        if (active) setLoadingContacts(false);
      });
    api
      .get("/statuses")
      .then((response) => {
        if (!active) return;
        const nextStatuses: StatusUpdateDto[] = response.data.statuses ?? [];
        setStatuses(nextStatuses);
        setStatusText(nextStatuses.find((status) => status.isMine)?.text ?? "");
      })
      .catch((error) => {
        if (active) setStatusError(apiError(error));
      });
    return () => {
      active = false;
    };
  }, []);

  const saveStatus = async (event: React.FormEvent) => {
    event.preventDefault();
    setStatusBusy(true);
    setStatusError("");
    try {
      const formData = new FormData();
      formData.append("text", statusText);
      if (statusMedia) formData.append("files", statusMedia, statusMedia.name);
      const response = await api.post("/statuses", formData);
      setStatuses((current) => [
        response.data.status,
        ...current.filter((status) => !status.isMine),
      ]);
      setStatusMedia(null);
      setStatusText(response.data.status.text);
      toast.success("Status shared for 24 hours");
    } catch (error) {
      setStatusError(apiError(error));
    } finally {
      setStatusBusy(false);
    }
  };

  const clearStatus = async () => {
    setStatusBusy(true);
    setStatusError("");
    try {
      await api.delete("/statuses");
      setStatuses((current) => current.filter((status) => !status.isMine));
      setStatusText("");
      toast.success("Status removed");
    } catch (error) {
      setStatusError(apiError(error));
    } finally {
      setStatusBusy(false);
    }
  };

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearchError("");
      setLoadingSearch(false);
      return;
    }

    let active = true;
    const timer = setTimeout(() => {
      setLoadingSearch(true);
      setSearchError("");
      api
        .get(`/users?query=${encodeURIComponent(trimmed)}`)
        .then((response) => {
          if (active) setResults(response.data.users ?? []);
        })
        .catch((error) => {
          if (active) setSearchError(apiError(error));
        })
        .finally(() => {
          if (active) setLoadingSearch(false);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);

  const saveContact = async (person: PublicUser) => {
    setBusyContactId(person.id);
    try {
      const response = await api.post(`/contacts/${person.id}`);
      setContacts((current) => [
        response.data.contact,
        ...current.filter((contact) => contact.id !== person.id),
      ]);
      toast.success(`${person.username} saved to contacts`);
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setBusyContactId(null);
    }
  };

  const removeContact = async (person: PublicUser) => {
    setBusyContactId(person.id);
    try {
      await api.delete(`/contacts/${person.id}`);
      setContacts((current) => current.filter((contact) => contact.id !== person.id));
      toast.success(`${person.username} removed from contacts`);
    } catch (error) {
      toast.error(apiError(error));
    } finally {
      setBusyContactId(null);
    }
  };

  return (
    <section
      aria-label="Contacts"
      className="flex-1 min-h-0 overflow-y-auto glass-scroll p-space-4 sm:p-space-6"
    >
      <div className="max-w-4xl mx-auto flex flex-col gap-space-5">
        <header>
          <div className="flex items-center gap-space-2">
            <Users className="w-5 h-5 text-light-primary dark:text-dark-primary" aria-hidden="true" />
            <h1 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">Contacts</h1>
          </div>
          <p className="text-secondary-md text-light-text-secondary dark:text-dark-text-secondary mt-space-1">
            Find people, save contacts, and start a conversation.
          </p>
        </header>

        <section aria-labelledby="statuses-heading" className="glass-panel rounded-window p-space-4 sm:p-space-5 flex flex-col gap-space-3">
          <div className="flex items-center justify-between gap-space-2">
            <div>
              <h2 id="statuses-heading" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Status
              </h2>
              <p className="text-caption-sm text-light-text-tertiary dark:text-dark-text-tertiary mt-space-0.5">
                Text, image, and video updates disappear after 24 hours.
              </p>
            </div>
          </div>
          <form onSubmit={(event) => void saveStatus(event)} className="flex flex-col sm:flex-row gap-space-2">
            <label className="flex-1 min-w-0">
              <span className="sr-only">Your status</span>
              <textarea
                value={statusText}
                onChange={(event) => setStatusText(event.target.value)}
                maxLength={280}
                rows={2}
                placeholder="Share a short update…"
                aria-label="Your status"
                className="ui-input-sm w-full resize-y"
              />
            </label>
            <div className="flex sm:flex-col items-center sm:items-stretch justify-between sm:justify-end gap-space-2">
              <span className="text-caption-sm text-light-text-tertiary dark:text-dark-text-tertiary" aria-live="polite">
                {statusText.length}/280
              </span>
              <button
                type="submit"
                disabled={statusBusy || (!statusText.trim() && !statusMedia)}
                className="ui-btn-compact bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary disabled:opacity-50"
              >
                {statusBusy ? <LoaderCircle className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Send className="w-4 h-4" aria-hidden="true" />}
                <span>Share</span>
              </button>
            </div>
          </form>
          <label className="w-fit min-h-[40px] px-space-3 py-space-2 rounded-input surface-card text-secondary-md inline-flex items-center gap-space-2 cursor-pointer hover:bg-light-primary/5 dark:hover:bg-white/5">
            <Image className="w-4 h-4 text-light-primary dark:text-dark-primary" aria-hidden="true" />
            <span>Add image or video</span>
            <input
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.gif,.mp4,.webm"
              aria-label="Add an image or video to your status"
              className="sr-only"
              onChange={(event) => setStatusMedia(event.target.files?.[0] ?? null)}
            />
          </label>
          {statusMedia && statusMediaPreview && (
            <div className="relative max-w-md rounded-input overflow-hidden surface-card">
              {statusMedia.type.startsWith("video/") ? (
                <video src={statusMediaPreview} controls playsInline className="w-full max-h-64 object-contain" />
              ) : (
                <img src={statusMediaPreview} alt="Status media preview" className="w-full max-h-64 object-contain" />
              )}
              <button
                type="button"
                aria-label="Remove selected status media"
                onClick={() => setStatusMedia(null)}
                className="absolute top-space-2 right-space-2 w-8 h-8 rounded-pill bg-ink-black/70 text-white inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
          {statusError && <p role="alert" className="text-caption-sm text-danger">{statusError}</p>}
          {statuses.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-2">
              {statuses.map((status) => (
                <article key={status.id} className="surface-card rounded-input p-space-3 flex items-start gap-space-3 min-w-0">
                  <Avatar name={status.user.username} src={status.user.avatar} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-space-2">
                      <p className="text-secondary-md font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                        {status.isMine ? "Your status" : status.user.username}
                      </p>
                      <time
                        className="text-caption-sm text-light-text-tertiary dark:text-dark-text-tertiary shrink-0"
                        dateTime={status.createdAt}
                      >
                        {new Date(status.createdAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                      </time>
                    </div>
                    <p className="text-secondary-md text-light-text-secondary dark:text-dark-text-secondary whitespace-pre-wrap break-words mt-space-1">
                      {status.text}
                    </p>
                    {status.media && (
                      status.media.category === "video" ? (
                        <video
                          src={resolveAttachmentUrl(status.media.url)}
                          controls
                          playsInline
                          aria-label={`${status.user.username}'s status video`}
                          className="w-full max-h-64 rounded-input mt-space-2 bg-ink-black object-contain"
                        />
                      ) : (
                        <img
                          src={resolveAttachmentUrl(status.media.url)}
                          alt={`${status.user.username}'s status`}
                          className="w-full max-h-64 rounded-input mt-space-2 object-contain"
                        />
                      )
                    )}
                  </div>
                  {status.isMine && (
                    <button
                      type="button"
                      aria-label="Remove your status"
                      title="Remove status"
                      disabled={statusBusy}
                      onClick={() => void clearStatus()}
                      className="ui-icon-btn-sm text-light-text-tertiary dark:text-dark-text-tertiary disabled:opacity-50"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        <div className="glass-panel rounded-window p-space-4 sm:p-space-5 flex flex-col gap-space-3">
          <label className="relative block">
            <span className="sr-only">Search people to add to contacts</span>
            <Search
              className="w-4 h-4 absolute left-space-3 top-1/2 -translate-y-1/2 text-light-text-tertiary dark:text-dark-text-tertiary"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by username"
              aria-label="Search people to add to contacts"
              className="ui-input-sm w-full pl-10"
            />
          </label>

          {query.trim().length < 2 ? (
            <p className="text-caption-sm text-light-text-tertiary dark:text-dark-text-tertiary">
              Enter at least two characters. People who limit discovery to contacts may not appear here.
            </p>
          ) : loadingSearch ? (
            <div className="flex items-center gap-space-2 text-secondary-md text-light-text-secondary dark:text-dark-text-secondary">
              <LoaderCircle className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Searching people…</span>
            </div>
          ) : searchError ? (
            <p role="alert" className="text-caption-sm text-danger">{searchError}</p>
          ) : results.length ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-2">
              {results.map((person) => {
                const isSaved = contacts.some((contact) => contact.id === person.id);
                const isBusy = busyContactId === person.id;
                return (
                  <article
                    key={person.id}
                    className="surface-card rounded-input p-space-3 flex items-center gap-space-3 min-w-0"
                  >
                    <Avatar name={person.username} src={person.avatar} size="sm" presence={person.online} />
                    <span className="text-secondary-md font-medium text-light-on-surface dark:text-dark-on-surface truncate flex-1 min-w-0">
                      {person.username}
                    </span>
                    <button
                      type="button"
                      aria-label={isSaved ? `${person.username} is saved` : `Save ${person.username} as a contact`}
                      title={isSaved ? "Saved contact" : "Save contact"}
                      disabled={isSaved || busyContactId !== null}
                      onClick={() => void saveContact(person)}
                      className="ui-icon-btn-sm text-light-primary dark:text-dark-primary disabled:opacity-50"
                    >
                      {isBusy ? (
                        <LoaderCircle className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : isSaved ? (
                        <Check className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <UserPlus className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={`Message ${person.username}`}
                      onClick={() => onOpenUser(person)}
                      className="ui-icon-btn-sm text-light-primary dark:text-dark-primary"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="text-caption-sm text-light-text-tertiary dark:text-dark-text-tertiary">
              No discoverable users match “{query.trim()}”.
            </p>
          )}
        </div>

        <section aria-labelledby="saved-contacts-heading" className="flex flex-col gap-space-3">
          <div className="flex items-baseline justify-between gap-space-2">
            <h2
              id="saved-contacts-heading"
              className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface"
            >
              Saved contacts
            </h2>
            <span className="text-caption-sm text-light-text-tertiary dark:text-dark-text-tertiary">
              {contacts.length}
            </span>
          </div>

          {contactError ? (
            <p role="alert" className="text-caption-sm text-danger">{contactError}</p>
          ) : loadingContacts ? (
            <div className="glass-panel rounded-window p-space-5 flex items-center justify-center gap-space-2 text-secondary-md text-light-text-secondary dark:text-dark-text-secondary">
              <LoaderCircle className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Loading contacts…</span>
            </div>
          ) : contacts.length ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-2">
              {contacts.map((person) => (
                <article
                  key={person.id}
                  className="glass-panel rounded-window p-space-3 sm:p-space-4 flex items-center gap-space-3 min-w-0"
                >
                  <Avatar name={person.username} src={person.avatar} size="md" presence={person.online} />
                  <div className="min-w-0 flex-1">
                    <p className="text-secondary-md font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                      {person.username}
                    </p>
                    <p className="text-caption-sm text-light-text-tertiary dark:text-dark-text-tertiary">
                      {person.online ? "Online" : "Saved contact"}
                    </p>
                    {person.bio && (
                      <p className="text-caption-sm text-light-text-secondary dark:text-dark-text-secondary truncate mt-space-0.5">
                        {person.bio}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Message ${person.username}`}
                    title="Start conversation"
                    onClick={() => onOpenUser(person)}
                    className="ui-icon-btn-sm text-light-primary dark:text-dark-primary"
                  >
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${person.username} from contacts`}
                    title="Remove contact"
                    disabled={busyContactId !== null}
                    onClick={() => void removeContact(person)}
                    className="ui-icon-btn-sm text-danger disabled:opacity-50"
                  >
                    {busyContactId === person.id ? (
                      <LoaderCircle className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <UserMinus className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <div className="glass-panel rounded-window p-space-6 text-center">
              <p className="text-secondary-md font-medium text-light-on-surface dark:text-dark-on-surface">
                No saved contacts yet
              </p>
              <p className="text-caption-sm text-light-text-tertiary dark:text-dark-text-tertiary mt-space-1">
                Search for someone above and save them here.
              </p>
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
