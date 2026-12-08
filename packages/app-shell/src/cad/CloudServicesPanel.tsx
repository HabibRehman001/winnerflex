import { useEffect, useState } from "react";
import {
  cloudStatusLabel,
  useCloudStore,
} from "./cloudStore.js";
import { usePerspectiveStore } from "./perspectiveStore.js";

/**
 * CloudServices panel — sign-in stub + localStorage cloud-slot push/pull.
 * No network; mimics Winner Flex CloudServicesGateway sync chrome.
 */
export function CloudServicesPanel() {
  const signedIn = useCloudStore((s) => s.signedIn);
  const userEmail = useCloudStore((s) => s.userEmail);
  const userDisplayName = useCloudStore((s) => s.userDisplayName);
  const status = useCloudStore((s) => s.status);
  const lastMessage = useCloudStore((s) => s.lastMessage);
  const lastPushAt = useCloudStore((s) => s.lastPushAt);
  const lastPullAt = useCloudStore((s) => s.lastPullAt);
  const slotMeta = useCloudStore((s) => s.slotMeta);
  const signIn = useCloudStore((s) => s.signIn);
  const signOut = useCloudStore((s) => s.signOut);
  const pushProject = useCloudStore((s) => s.pushProject);
  const pullProject = useCloudStore((s) => s.pullProject);
  const clearCloudSlot = useCloudStore((s) => s.clearCloudSlot);
  const refreshSlotMeta = useCloudStore((s) => s.refreshSlotMeta);
  const showToast = usePerspectiveStore((s) => s.showToast);

  const [emailDraft, setEmailDraft] = useState("designer@studiocad.local");
  const [nameDraft, setNameDraft] = useState("Designer");

  useEffect(() => {
    refreshSlotMeta();
  }, [refreshSlotMeta]);

  useEffect(() => {
    if (signedIn && userEmail) setEmailDraft(userEmail);
    if (signedIn && userDisplayName) setNameDraft(userDisplayName);
  }, [signedIn, userEmail, userDisplayName]);

  const onPush = () => {
    const result = pushProject();
    showToast(result.ok ? "Pushed to cloud slot" : result.error);
  };

  const onPull = () => {
    const result = pullProject();
    showToast(result.ok ? "Pulled from cloud slot" : result.error);
  };

  return (
    <div
      className="wf-cloud"
      id="cloud-services-panel"
      aria-label="CloudServices panel"
    >
      <header className="wf-cloud-head">
        <h3>CloudServices</h3>
        <p>Local stub · no network · localStorage slot</p>
      </header>

      <div className="wf-cloud-scroll">
        <section className="wf-cloud-section" id="cloud-auth-section">
          <h4>Account</h4>
          {signedIn ? (
            <div className="wf-cloud-signed">
              <p id="cloud-signed-as">
                Signed in as <strong>{userDisplayName}</strong>
                <br />
                <span className="cad-muted">{userEmail}</span>
              </p>
              <button
                type="button"
                id="cloud-sign-out"
                className="wf-cloud-btn"
                onClick={() => {
                  signOut();
                  showToast("Signed out of CloudServices");
                }}
              >
                Sign out
              </button>
            </div>
          ) : (
            <form
              className="wf-cloud-signin"
              id="cloud-sign-in-form"
              onSubmit={(e) => {
                e.preventDefault();
                signIn(emailDraft, nameDraft);
                showToast("Signed in (stub)");
              }}
            >
              <label htmlFor="cloud-email">
                Email
                <input
                  id="cloud-email"
                  type="email"
                  value={emailDraft}
                  onChange={(e) => setEmailDraft(e.target.value)}
                  autoComplete="username"
                />
              </label>
              <label htmlFor="cloud-display-name">
                Display name
                <input
                  id="cloud-display-name"
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  autoComplete="nickname"
                />
              </label>
              <button type="submit" id="cloud-sign-in" className="wf-cloud-btn primary">
                Sign in (stub)
              </button>
            </form>
          )}
        </section>

        <section className="wf-cloud-section" id="cloud-sync-section">
          <h4>Project sync</h4>
          <p className="cad-muted" id="cloud-sync-hint">
            Push / pull StudioCAD project JSON to a browser cloud slot
            (mimics gateway sync).
          </p>
          <div className="wf-cloud-actions">
            <button
              type="button"
              id="cloud-push"
              className="wf-cloud-btn primary"
              disabled={!signedIn || status === "syncing"}
              onClick={onPush}
            >
              Push to cloud
            </button>
            <button
              type="button"
              id="cloud-pull"
              className="wf-cloud-btn"
              disabled={!signedIn || status === "syncing"}
              onClick={onPull}
            >
              Pull from cloud
            </button>
            <button
              type="button"
              id="cloud-clear-slot"
              className="wf-cloud-btn danger"
              disabled={status === "syncing"}
              onClick={() => {
                clearCloudSlot();
                showToast("Cloud slot cleared");
              }}
            >
              Clear slot
            </button>
          </div>
        </section>

        <section className="wf-cloud-section" id="cloud-slot-meta">
          <h4>Slot status</h4>
          <dl className="wf-cloud-meta">
            <div>
              <dt>Status</dt>
              <dd id="cloud-status-label">{cloudStatusLabel(status)}</dd>
            </div>
            <div>
              <dt>Slot project</dt>
              <dd id="cloud-slot-name">
                {slotMeta ? slotMeta.projectName : "— empty —"}
              </dd>
            </div>
            <div>
              <dt>Size</dt>
              <dd id="cloud-slot-bytes">
                {slotMeta ? `${slotMeta.bytes} bytes` : "—"}
              </dd>
            </div>
            <div>
              <dt>Last push</dt>
              <dd id="cloud-last-push">{lastPushAt ?? slotMeta?.pushedAt ?? "—"}</dd>
            </div>
            <div>
              <dt>Last pull</dt>
              <dd id="cloud-last-pull">{lastPullAt ?? "—"}</dd>
            </div>
          </dl>
          {lastMessage ? (
            <p className="wf-cloud-message" id="cloud-last-message">
              {lastMessage}
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}
