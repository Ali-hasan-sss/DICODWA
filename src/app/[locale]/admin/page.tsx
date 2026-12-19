"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import type { Artwork, ContactMessage, HeroPlayback, HeroSlide, LocaleCopy, Order, SectionBackground, ShowcaseSection } from "@/lib/types";
import { artworkClips } from "@/lib/artwork-media";
import { playableMediaUrl } from "@/lib/hero-slides";
import {
  ArtworkPhotoField,
  deleteRemovedArtworkPhotos,
  deleteUnsavedArtworkPhotos,
  type ArtworkPhoto,
} from "@/components/admin/ArtworkPhotoField";
import { BackgroundsEditor } from "@/components/admin/BackgroundsEditor";
import { HeroSlidesEditor } from "@/components/admin/HeroSlidesEditor";
import { ShowcaseEditor } from "@/components/admin/ShowcaseEditor";
import { SiteCopyEditor } from "@/components/admin/SiteCopyEditor";
import { ButtonSpinner, pushToast } from "@/components/Toast";

const emptyForm = {
  id: "",
  titleEn: "",
  titleAr: "",
  descEn: "",
  descAr: "",
  price: "",
  photos: [] as ArtworkPhoto[],
  mediumEn: "",
  mediumAr: "",
  dimensions: "",
  year: String(new Date().getFullYear()),
  status: "available",
  featured: true,
};

export default function AdminPage() {
  const t = useTranslations("admin");
  const locale = useLocale();
  const [authed, setAuthed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [tab, setTab] = useState<
    "hero" | "backgrounds" | "showcase" | "texts" | "artworks" | "orders" | "messages"
  >("hero");
  const [artworks, setArtworks] = useState<Artwork[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [savedPhotoSrcs, setSavedPhotoSrcs] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [whatsappSaving, setWhatsappSaving] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [heroSlides, setHeroSlides] = useState<HeroSlide[]>([]);
  const [heroPlayback, setHeroPlayback] = useState<HeroPlayback>({
    autoplay: true,
    intervalSeconds: 7,
  });
  const [backgrounds, setBackgrounds] = useState<SectionBackground[]>([]);
  const [showcase, setShowcase] = useState<ShowcaseSection | null>(null);
  const [copy, setCopy] = useState<LocaleCopy | null>(null);
  const [whatsapp, setWhatsapp] = useState("");
  const [whatsappStatus, setWhatsappStatus] = useState("");
  const [filmUrl, setFilmUrl] = useState("");
  const [filmSaving, setFilmSaving] = useState(false);
  const [filmStatus, setFilmStatus] = useState("");
  const closeArtworkRef = useRef<() => void>(() => {});

  const loadData = useCallback(async () => {
    const res = await fetch("/api/admin");
    if (!res.ok) {
      setAuthed(false);
      setLoading(false);
      return;
    }
    const data = await res.json();
    setAuthed(true);
    setArtworks(data.artworks || []);
    setOrders(data.orders || []);
    setMessages(data.messages || []);
    setHeroSlides(data.site?.heroSlides || []);
    setHeroPlayback(data.site?.heroPlayback || { autoplay: true, intervalSeconds: 7 });
    setBackgrounds(data.site?.backgrounds || []);
    setShowcase(data.site?.showcase || null);
    setCopy(data.copy || null);
    setWhatsapp(data.site?.whatsapp || "");
    setFilmUrl(data.site?.filmUrl || "");
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!formOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") closeArtworkRef.current();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [formOpen]);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setLoginError("");
    setLoginBusy(true);
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    setLoginBusy(false);
    if (!res.ok) {
      setLoginError(t("invalidPassword"));
      pushToast("err", t("invalidPassword"));
      return;
    }
    setPassword("");
    await loadData();
  }

  async function handleLogout() {
    await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    setAuthed(false);
  }

  function editArtwork(art: Artwork) {
    const clips = artworkClips(art);
    const srcs = clips.flatMap((clip) => (clip.poster ? [clip.src, clip.poster] : [clip.src]));
    setSavedPhotoSrcs(srcs);
    setPhotoError("");
    setForm({
      id: art.id,
      titleEn: art.title.en,
      titleAr: art.title.ar,
      descEn: art.description.en,
      descAr: art.description.ar,
      price: art.price ? String(art.price) : "",
      photos: clips.map((clip, index) => ({
        id: `saved-${art.id}-${index}`,
        type: clip.type,
        src: clip.src,
        ...(clip.poster ? { poster: clip.poster } : {}),
      })),
      mediumEn: art.medium.en,
      mediumAr: art.medium.ar,
      dimensions: art.dimensions,
      year: String(art.year),
      status: art.status,
      featured: art.featured,
    });
    setFormOpen(true);
  }

  function openArtworkForm() {
    setSavedPhotoSrcs([]);
    setPhotoError("");
    setForm(emptyForm);
    setFormOpen(true);
  }

  function closeArtworkForm() {
    void deleteUnsavedArtworkPhotos(form.photos, savedPhotoSrcs);
    setSavedPhotoSrcs([]);
    setPhotoError("");
    setForm(emptyForm);
    setFormOpen(false);
  }
  closeArtworkRef.current = closeArtworkForm;

  async function saveArtwork(e: FormEvent) {
    e.preventDefault();
    const cover = form.photos.find((photo) => photo.type === "image")?.src || "";
    if (!cover) {
      setPhotoError("missing");
      pushToast("err", t("artworkNeedsPhoto"));
      return;
    }
    setPhotoError("");
    setSaving(true);
    const media = form.photos.map((photo) =>
      photo.type === "video"
        ? { type: "video" as const, src: photo.src, ...(photo.poster ? { poster: photo.poster } : {}) }
        : { type: "image" as const, src: photo.src }
    );
    const payload = {
      id: form.id || undefined,
      title: { en: form.titleEn, ar: form.titleAr },
      description: { en: form.descEn, ar: form.descAr },
      price: form.price.trim() ? Number(form.price) : null,
      image: cover,
      media,
      medium: { en: form.mediumEn, ar: form.mediumAr },
      dimensions: form.dimensions,
      year: Number(form.year),
      status: form.status,
      featured: form.featured,
    };

    const editing = Boolean(form.id);
    const res = await fetch("/api/artworks/manage", {
      method: editing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSaving(false);
    if (res.ok) {
      await deleteRemovedArtworkPhotos(
        savedPhotoSrcs,
        form.photos.flatMap((photo) => (photo.poster ? [photo.src, photo.poster] : [photo.src]))
      );
      setSavedPhotoSrcs([]);
      setForm(emptyForm);
      setFormOpen(false);
      await loadData();
      pushToast("ok", editing ? t("toastUpdated") : t("toastAdded"));
    } else {
      pushToast("err", t("toastFailed"));
    }
  }

  async function removeArtwork(id: string) {
    if (!confirm(t("confirmDelete"))) return;
    setDeletingId(id);
    const res = await fetch(`/api/artworks/manage?id=${id}`, { method: "DELETE" });
    setDeletingId("");
    if (!res.ok) {
      pushToast("err", t("toastFailed"));
      return;
    }
    pushToast("ok", t("toastDeleted"));
    await loadData();
  }

  const panels = {
    hero: { group: t("navHome"), title: t("heroTitle"), hint: t("whereHero") },
    backgrounds: { group: t("navHome"), title: t("backgroundsTitle"), hint: t("whereBackgrounds") },
    showcase: { group: t("navHome"), title: t("showcaseTitle"), hint: t("whereShowcase") },
    texts: { group: t("navHome"), title: t("textsTitle"), hint: t("whereTexts") },
    artworks: { group: t("navStudio"), title: t("artworks"), hint: t("artworkHelp") },
    orders: { group: t("navDesk"), title: t("orders"), hint: t("ordersHelp") },
    messages: { group: t("navDesk"), title: t("messages"), hint: t("messagesHelp") },
  } as const;
  const current = panels[tab];
  const navGroups = [
    {
      label: t("navHome"),
      items: [
        { id: "hero" as const, label: t("hero") },
        { id: "backgrounds" as const, label: t("backgrounds") },
        { id: "showcase" as const, label: t("showcase") },
        { id: "texts" as const, label: t("texts") },
      ],
    },
    {
      label: t("navStudio"),
      items: [{ id: "artworks" as const, label: t("artworks"), count: artworks.length }],
    },
    {
      label: t("navDesk"),
      items: [
        { id: "orders" as const, label: t("orders"), count: orders.length },
        { id: "messages" as const, label: t("messages"), count: messages.length },
      ],
    },
  ];

  if (loading) {
    return (
      <div className="admin-page">
        <p className="form-status admin-loading">
          <ButtonSpinner />
        </p>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="admin-page">
        <div className="admin-login">
          <form className="admin-card admin-form" onSubmit={handleLogin}>
            <p className="admin-kicker">DICODWA</p>
            <h1>{t("login")}</h1>
            <label className="admin-field">
              <span>{t("password")}</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
            <button type="submit" className={`btn-primary${loginBusy ? " is-busy" : ""}`} disabled={loginBusy} aria-busy={loginBusy}>
              {loginBusy && <ButtonSpinner />}
              {t("submit")}
            </button>
            {loginError && <p className="form-status err">{loginError}</p>}
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <div className="admin-shell">
        <aside className="admin-nav">
          <p className="admin-brand">DICODWA</p>
          {navGroups.map((group) => (
            <div key={group.label} className="admin-nav-group">
              <p className="admin-nav-label">{group.label}</p>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`admin-nav-link${tab === item.id ? " active" : ""}`}
                  aria-current={tab === item.id ? "page" : undefined}
                  onClick={() => setTab(item.id)}
                >
                  <span>{item.label}</span>
                  {"count" in item && <span className="admin-count">{item.count}</span>}
                </button>
              ))}
            </div>
          ))}
          <div className="admin-nav-actions">
            <Link href="/" className="btn-primary">
              {t("viewSite")}
            </Link>
            <button type="button" className="btn-primary" onClick={handleLogout}>
              {t("logout")}
            </button>
          </div>
        </aside>
        <div className="admin-workspace">
          <header className="admin-panel-head">
            <p className="admin-kicker">{current.group}</p>
            <h1>{current.title}</h1>
            <p>{current.hint}</p>
          </header>

      {tab === "hero" && (
        <form
          className="admin-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setFilmStatus("");
            setFilmSaving(true);
            const res = await fetch("/api/film", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ filmUrl }),
            });
            const body = await res.json().catch(() => ({}));
            setFilmSaving(false);
            if (!res.ok) {
              setFilmStatus(body.error || "error");
              pushToast("err", body.error === "bad_url" ? t("filmBad") : t("filmError"));
              return;
            }
            setFilmUrl(body.filmUrl || "");
            setFilmStatus("saved");
            pushToast("ok", t("filmSaved"));
          }}
        >
          <h2 className="admin-block-title">{t("filmTitle")}</h2>
          <p className="form-status">{t("filmHelp")}</p>
          <label className="admin-field">
            <span>{t("filmLabel")}</span>
            <input
              value={filmUrl}
              type="url"
              inputMode="url"
              placeholder="https://www.youtube.com/watch?v="
              onChange={(event) => setFilmUrl(event.target.value)}
            />
          </label>
          <button type="submit" className={`btn-primary${filmSaving ? " is-busy" : ""}`} disabled={filmSaving} aria-busy={filmSaving}>
            {filmSaving && <ButtonSpinner />}
            {t("filmSave")}
          </button>
          {filmStatus && (
            <p className={`form-status ${filmStatus === "saved" ? "ok" : "err"}`}>
              {filmStatus === "saved" ? t("filmSaved") : filmStatus === "bad_url" ? t("filmBad") : t("filmError")}
            </p>
          )}
        </form>
      )}

      {tab === "hero" && heroSlides.length > 0 && (
        <HeroSlidesEditor
          initialSlides={heroSlides}
          initialPlayback={heroPlayback}
          onUpdate={(slides, playback) => {
            setHeroSlides(slides);
            setHeroPlayback(playback);
          }}
        />
      )}

      {tab === "backgrounds" && backgrounds.length > 0 && (
        <BackgroundsEditor initialBackgrounds={backgrounds} />
      )}

      {tab === "showcase" && showcase && (
        <ShowcaseEditor initial={showcase} onUpdate={setShowcase} />
      )}

      {tab === "texts" && copy && <SiteCopyEditor key={locale} initialCopy={copy} />}

      {tab === "artworks" && (
        <>
          <form
            className="admin-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setWhatsappStatus("");
              setWhatsappSaving(true);
              const res = await fetch("/api/whatsapp", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ whatsapp }),
              });
              const body = await res.json().catch(() => ({}));
              setWhatsappSaving(false);
              if (!res.ok) {
                setWhatsappStatus(body.error || "error");
                pushToast("err", body.error === "bad_number" ? t("whatsappBad") : t("whatsappError"));
                return;
              }
              setWhatsapp(body.whatsapp || "");
              setWhatsappStatus("saved");
              pushToast("ok", t("whatsappSaved"));
            }}
          >
            <h2 className="admin-block-title">{t("whatsappTitle")}</h2>
            <p className="form-status">{t("whatsappHelp")}</p>
            <label className="admin-field">
              <span>{t("whatsappNumber")}</span>
              <input
                value={whatsapp}
                inputMode="tel"
                placeholder="9677xxxxxxx"
                onChange={(e) => setWhatsapp(e.target.value)}
              />
            </label>
            <button type="submit" className={`btn-primary${whatsappSaving ? " is-busy" : ""}`} disabled={whatsappSaving} aria-busy={whatsappSaving}>
              {whatsappSaving && <ButtonSpinner />}
              {t("whatsappSave")}
            </button>
            {whatsappStatus && (
              <p className={`form-status ${whatsappStatus === "saved" ? "ok" : "err"}`}>
                {whatsappStatus === "saved"
                  ? t("whatsappSaved")
                  : whatsappStatus === "bad_number"
                    ? t("whatsappBad")
                    : t("whatsappError")}
              </p>
            )}
          </form>
          <div className="admin-works-bar">
            <button type="button" className="btn-primary admin-save" onClick={openArtworkForm}>
              {t("add")}
            </button>
          </div>
          {formOpen && (
          <div className="admin-modal-back" onClick={closeArtworkForm}>
          <div
            className="admin-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="artwork-form-title"
            onClick={(event) => event.stopPropagation()}
          >
          <div className="admin-modal-head">
            <h2 id="artwork-form-title">{form.id ? t("edit") : t("add")}</h2>
            <button type="button" className="admin-modal-x" aria-label={t("cancel")} onClick={closeArtworkForm}>
              ×
            </button>
          </div>
          <form id="artwork-form" className="admin-form" onSubmit={saveArtwork}>
            <ArtworkPhotoField
              photos={form.photos}
              savedSrcs={savedPhotoSrcs}
              onChange={(photos) => {
                setPhotoError("");
                setForm({ ...form, photos });
              }}
            />
            {photoError && <p className="form-status err">{t("artworkNeedsPhoto")}</p>}
            <div className="grid-2">
              <label className="admin-field">
                <span>{t("titleEn")}</span>
                <input
                  value={form.titleEn}
                  onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
                  autoFocus
                  required
                />
              </label>
              <label className="admin-field">
                <span>{t("titleAr")}</span>
                <input
                  value={form.titleAr}
                  onChange={(e) => setForm({ ...form, titleAr: e.target.value })}
                  required
                />
              </label>
            </div>
            <div className="grid-2">
              <label className="admin-field">
                <span>{t("descEn")}</span>
                <textarea
                  value={form.descEn}
                  onChange={(e) => setForm({ ...form, descEn: e.target.value })}
                  rows={3}
                  required
                />
              </label>
              <label className="admin-field">
                <span>{t("descAr")}</span>
                <textarea
                  value={form.descAr}
                  onChange={(e) => setForm({ ...form, descAr: e.target.value })}
                  rows={3}
                  required
                />
              </label>
            </div>
            <div className="grid-2">
              <label className="admin-field">
                <span>{t("price")}</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.price}
                  placeholder={t("priceOptional")}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
              </label>
              <label className="admin-field">
                <span>{t("mediumEn")}</span>
                <input
                  value={form.mediumEn}
                  onChange={(e) => setForm({ ...form, mediumEn: e.target.value })}
                  required
                />
              </label>
              <label className="admin-field">
                <span>{t("mediumAr")}</span>
                <input
                  value={form.mediumAr}
                  onChange={(e) => setForm({ ...form, mediumAr: e.target.value })}
                  required
                />
              </label>
            </div>
            <div className="grid-2">
              <label className="admin-field">
                <span>{t("dimensions")}</span>
                <input
                  value={form.dimensions}
                  onChange={(e) =>
                    setForm({ ...form, dimensions: e.target.value })
                  }
                  required
                />
              </label>
              <label className="admin-field">
                <span>{t("year")}</span>
                <input
                  type="number"
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: e.target.value })}
                />
              </label>
            </div>
            <div className="grid-2">
              <label className="admin-field">
                <span>{t("status")}</span>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="available">{t("available")}</option>
                  <option value="sold">{t("sold")}</option>
                </select>
              </label>
              <label className="admin-field admin-check">
                <span>{t("featured")}</span>
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) =>
                    setForm({ ...form, featured: e.target.checked })
                  }
                />
              </label>
            </div>
            <div className="admin-actions">
              <button type="submit" className={`btn-primary admin-save${saving ? " is-busy" : ""}`} disabled={saving} aria-busy={saving}>
                {saving && <ButtonSpinner />}
                {t("save")}
              </button>
              <button type="button" className="btn-primary" onClick={closeArtworkForm}>
                {t("cancel")}
              </button>
            </div>
          </form>
          </div>
          </div>
          )}

          <ul className="admin-works">
            {artworks.map((art) => (
              <li key={art.id} className="admin-work">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={playableMediaUrl(art.image)} alt="" />
                <div className="admin-work-body">
                  <h3>{locale === "ar" ? art.title.ar : art.title.en}</h3>
                  <p>
                    {art.price ? `$${art.price} · ` : ""}
                    {art.status === "sold" ? t("sold") : t("available")}
                  </p>
                  <div className="admin-work-actions">
                    <button type="button" className="btn-primary" onClick={() => editArtwork(art)}>
                      {t("edit")}
                    </button>
                    <button
                      type="button"
                      className={`btn-primary${deletingId === art.id ? " is-busy" : ""}`}
                      disabled={deletingId === art.id}
                      aria-busy={deletingId === art.id}
                      onClick={() => removeArtwork(art.id)}
                    >
                      {deletingId === art.id && <ButtonSpinner />}
                      {t("delete")}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === "orders" && (
        orders.length === 0 ? (
          <p className="form-status">{t("noOrders")}</p>
        ) : (
          <div className="admin-records">
            {orders.map((o) => (
              <article key={o.id} className="admin-record">
                <header>
                  <h3>{o.artworkTitle}</h3>
                  <time dateTime={o.createdAt}>{new Date(o.createdAt).toLocaleString(locale)}</time>
                </header>
                <p>
                  <strong>{t("amount")}: </strong>${o.amount} {o.currency}
                  {" · "}
                  <strong>{t("status")}: </strong>
                  {o.status}
                </p>
                <p>
                  <strong>{t("customer")}: </strong>
                  {o.customerEmail || "—"}
                </p>
              </article>
            ))}
          </div>
        )
      )}

      {tab === "messages" && (
        messages.length === 0 ? (
          <p className="form-status">{t("noMessages")}</p>
        ) : (
          <div className="admin-records">
            {messages.map((m) => (
              <article key={m.id} className="admin-record">
                <header>
                  <h3>{m.name}</h3>
                  <time dateTime={m.createdAt}>{new Date(m.createdAt).toLocaleString(locale)}</time>
                </header>
                <p>
                  <strong>{t("email")}: </strong>
                  {m.email}
                </p>
                <p>{m.message}</p>
              </article>
            ))}
          </div>
        )
      )}
        </div>
      </div>
    </div>
  );
}
