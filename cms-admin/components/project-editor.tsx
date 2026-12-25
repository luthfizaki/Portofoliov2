"use client";

import { Archive, Check, Eye, ImagePlus, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import type { SessionUser } from "../lib/api";
import { apiUrl } from "../lib/api";
import { CmsWorkspace } from "./cms-workspace";
import { asPayload, blocksPayload, initialCaseStudy, initialState, savePayload, type CaseFeature, type CaseFeatureImage, type CaseStudyState, type EditableProject, type FormState, type GalleryItem } from "./project-editor-content";
import { draftJson, editorSnapshot, isConfirmedProjectStatus, isEditorActionDisabled, isEditorDirty, mergeConfirmedProjectStatus, shouldApplyServerResponse, shouldProtectNavigation, type EditorRequestState } from "./project-editor-state";

export type { EditableProject } from "./project-editor-content";

function isConfirmedProject(value: unknown): value is EditableProject {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === "string" && typeof record.updatedAt === "string" && Array.isArray(record.blocks);
}

export function ProjectEditor({ project, user }: { project?: EditableProject; user: SessionUser }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => initialState(project));
  const [caseStudy, setCaseStudy] = useState<CaseStudyState>(() => initialCaseStudy(project));
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedProject, setSavedProject] = useState(project);
  const [stale, setStale] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [uploading, setUploading] = useState("");
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [copyingDraft, setCopyingDraft] = useState(false);
  const [createdProjectId, setCreatedProjectId] = useState("");
  const draftRevision = useRef(0);
  const [savedSnapshot, setSavedSnapshot] = useState(() => editorSnapshot(asPayload(initialState(project)), blocksPayload(project, initialCaseStudy(project))));
  const currentSnapshot = editorSnapshot(asPayload(form), blocksPayload(savedProject, caseStudy));
  const isDirty = isEditorDirty(savedSnapshot, currentSnapshot);
  const requestState: EditorRequestState = { dirty: isDirty, saving, publishing, loadingLatest };

  useEffect(() => {
    if (!shouldProtectNavigation(isDirty)) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  function confirmNavigation(destination = "another page") {
    if (!shouldProtectNavigation(isDirty)) return true;
    return window.confirm(`You have unsaved changes. Leave for ${destination}? Your local draft will be lost.`);
  }

  function applyConfirmedProject(nextProject: EditableProject) {
    const nextForm = initialState(nextProject);
    const nextCaseStudy = initialCaseStudy(nextProject);
    setSavedProject(nextProject);
    setForm(nextForm);
    setCaseStudy(nextCaseStudy);
    setSavedSnapshot(editorSnapshot(asPayload(nextForm), blocksPayload(nextProject, nextCaseStudy)));
    setCreatedProjectId("");
  }

  function applyServerBaseline(nextProject: EditableProject) {
    const nextForm = initialState(nextProject);
    const nextCaseStudy = initialCaseStudy(nextProject);
    setSavedProject(nextProject);
    setSavedSnapshot(editorSnapshot(asPayload(nextForm), blocksPayload(nextProject, nextCaseStudy)));
  }

  function setField<K extends keyof FormState>(field: K, value: FormState[K]) {
    if (!Object.is(form[field], value)) draftRevision.current += 1;
    setForm((current) => ({ ...current, [field]: value }));
  }

  function setCaseField<K extends keyof CaseStudyState>(field: K, value: CaseStudyState[K]) {
    if (!Object.is(caseStudy[field], value)) draftRevision.current += 1;
    setCaseStudy((current) => ({ ...current, [field]: value }));
  }

  function setGallery(index: number, patch: Partial<GalleryItem>) {
    const current = caseStudy.gallery[index];
    if (current && Object.entries(patch).some(([key, value]) => !Object.is(current[key as keyof GalleryItem], value))) draftRevision.current += 1;
    setCaseStudy((current) => ({
      ...current,
      gallery: current.gallery.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item),
    }));
  }

  function setFeature(index: number, patch: Partial<CaseFeatureImage>) {
    const current = caseStudy.feature?.images[index];
    if (current && Object.entries(patch).some(([key, value]) => !Object.is(current[key as keyof CaseFeatureImage], value))) draftRevision.current += 1;
    setCaseStudy((current) => current.feature ? {
      ...current,
      feature: {
        ...current.feature,
        images: current.feature.images.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item),
      },
    } : current);
  }

  async function uploadImage(target: "hero" | number | ["feature", number], file: File) {
    const uploadKey = Array.isArray(target) ? `feature-${target[1]}` : String(target);
    setUploading(uploadKey);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch(`${apiUrl}/api/v1/admin/media/upload`, { method: "POST", credentials: "include", body: formData });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success) { setError(body?.message ?? "Image could not be uploaded."); return; }
      if (target === "hero") setCaseField("heroVisualUrl", body.data.url);
      else if (Array.isArray(target)) setFeature(target[1], { url: body.data.url });
      else setGallery(target, { image: body.data.url });
    } catch {
      setError("Upload service is unavailable.");
    } finally {
      setUploading("");
    }
  }

  async function copyDraft() {
    setCopyingDraft(true);
    try {
      await navigator.clipboard.writeText(draftJson(asPayload(form, false), blocksPayload(savedProject, caseStudy)));
      setNotice("Local draft JSON copied to the clipboard.");
    } catch {
      setError("Could not copy the draft JSON. Your local draft is still preserved; use Download draft JSON instead.");
    } finally {
      setCopyingDraft(false);
    }
  }

  function downloadDraft() {
    const blob = new Blob([draftJson(asPayload(form, false), blocksPayload(savedProject, caseStudy))], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `project-draft-${savedProject?.slug ?? "new"}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice("Editor-owned draft JSON downloaded. Server-controlled fields are not included.");
  }

  async function loadLatestProject() {
    if (!savedProject || isEditorActionDisabled("loadLatest", requestState)) return;
    if (!window.confirm("Loading the latest project will replace this local draft. Copy the draft JSON first if you need to keep it.")) return;

    const requestRevision = draftRevision.current;
    setLoadingLatest(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${apiUrl}/api/v1/admin/projects/${savedProject.id}`, { credentials: "include" });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success || !isConfirmedProject(body.data)) throw new Error("Latest project could not be loaded.");
      if (!shouldApplyServerResponse(requestRevision, draftRevision.current)) {
        setError("The draft changed while the latest project was loading. Your draft is preserved; try loading again explicitly.");
        return;
      }
      applyConfirmedProject(body.data);
      setStale(false);
      setNotice("Latest project loaded. The local conflict draft was discarded.");
    } catch {
      setError("Could not load the latest project. Your local draft is still preserved.");
    } finally {
      setLoadingLatest(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isEditorActionDisabled("save", requestState)) return;
    const requestRevision = draftRevision.current;
    const projectAtRequest = savedProject;
    setError(""); setNotice(""); setStale(false); setSaving(true);
    try {
      const response = await fetch(`${apiUrl}/api/v1/admin/projects${projectAtRequest ? `/${projectAtRequest.id}` : ""}`, {
        method: projectAtRequest ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
        body: JSON.stringify(savePayload(projectAtRequest, form, caseStudy)),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success) {
        if (response.status === 409 && body?.code === "STALE_PROJECT") {
          setStale(true);
          setError("This project was changed by another editor. Your local draft is preserved; review it before loading the latest version.");
          return;
        }
        setError(body?.message ?? "Project could not be saved.");
        return;
      }
      if (!isConfirmedProject(body.data)) {
        setError("The server response was incomplete. Your local draft is preserved; no automatic recovery was attempted.");
        return;
      }
      const confirmedProject = body.data;
      const projectId = projectAtRequest?.id ?? confirmedProject.id;
      if (shouldApplyServerResponse(requestRevision, draftRevision.current)) {
        applyConfirmedProject(confirmedProject);
        if (!project) { router.replace(`/projects/${projectId}`); return; }
        setNotice("Project and case study detail saved successfully."); router.refresh();
      } else {
        applyServerBaseline(confirmedProject);
        if (!projectAtRequest) {
          setCreatedProjectId(confirmedProject.id);
          setNotice("Project created on the server. Your newer local changes remain unsaved; export them or open the created project explicitly.");
        } else {
          setNotice("The server save succeeded. Changes made while saving remain unsaved in this editor.");
        }
      }
    } catch { setError("CMS API is unavailable."); } finally { setSaving(false); }
  }

  async function transition(action: "publish" | "unpublish" | "delete") {
    const operation = action === "delete" ? "archive" : action;
    if (!project || isEditorActionDisabled(operation, requestState)) return;
    if ((action === "publish" || action === "unpublish") && isDirty) {
      setError("Save the local draft before publishing or unpublishing this project.");
      return;
    }
    if (action === "delete") {
      if (isDirty && !confirmNavigation("Archive project")) return;
      if (!window.confirm(`Archive "${project.title}"? It will be removed from the public project list and can be restored later.`)) return;
    }
    setError(""); setNotice(""); setPublishing(true);
    try {
      const response = await fetch(`${apiUrl}/api/v1/admin/projects/${project.id}${action === "delete" ? "" : `/${action}`}`, { method: action === "delete" ? "DELETE" : "POST", credentials: "include" });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.success) { setError(body?.message ?? "Project status could not be changed."); return; }
      if (action === "delete") { router.replace("/projects"); return; }
      if (!isConfirmedProjectStatus(body.data)) {
        setError("The server status response was incomplete. The editor state was not changed.");
        return;
      }
      const currentProject = savedProject ?? project;
      const nextProject = mergeConfirmedProjectStatus(currentProject, body.data);
      if (!nextProject) {
        setError("The server returned a different project. The editor state was not changed.");
        return;
      }
      const nextForm = { ...form, status: nextProject.status };
      setSavedProject(nextProject);
      setForm(nextForm);
      setSavedSnapshot(editorSnapshot(asPayload(nextForm), blocksPayload(nextProject, caseStudy)));
      setStale(false);
      setNotice(action === "publish" ? "Project published." : "Project moved to draft."); router.refresh();
    } catch { setError("CMS API is unavailable."); } finally { setPublishing(false); }
  }

  return (
    <CmsWorkspace user={user} active="Projects" title={project ? "Edit Project" : "New Project"} subtitle={project ? "Update project details and publishing settings." : "Create a new portfolio project."} onNavigate={confirmNavigation}>
      <div className="cms-module-body cms-editor-modern">
        <div className="cms-editor-modern__toolbar">
          <a href="/projects" onClick={(event) => {
            event.preventDefault();
            if (confirmNavigation("Projects")) router.push("/projects");
          }}>← Back to Projects</a>
          <div>
            <span className={`cms-editor__status status-${form.status.replaceAll("_", "-").toLowerCase()}`}>{form.status.replaceAll("_", " ")}</span>
            <span className={`cms-editor__draft-status${isDirty ? " is-dirty" : ""}`} aria-live="polite">{isDirty ? "Unsaved changes" : project ? "Saved" : "New draft"}</span>
            {project && <button className="cms-secondary-action" type="button" onClick={() => transition(form.status === "PUBLISHED" ? "unpublish" : "publish")} disabled={isEditorActionDisabled(form.status === "PUBLISHED" ? "unpublish" : "publish", requestState)} title={isDirty ? "Save changes before changing publish status" : undefined}>{form.status === "PUBLISHED" ? "Unpublish" : isDirty ? "Save before publish" : "Publish"}</button>}
            <button className="cms-module-primary" type="submit" form="project-editor" disabled={isEditorActionDisabled("save", requestState)}>{saving ? <Check size={16} /> : <Save size={16} />}{saving ? "Saving" : "Save Project"}</button>
          </div>
        </div>

        <form id="project-editor" className="cms-modern-form" onSubmit={save}>
          <section className="cms-editor-panel">
            <header><div><h2>Core Details</h2><p>Project name, URL, and primary case study content.</p></div><span>01</span></header>
            <div className="cms-form-grid">
              <label className="cms-field cms-field--wide">Title<input value={form.title} onChange={(event) => setField("title", event.target.value)} required /></label>
              <label className="cms-field">Slug<input value={form.slug} onChange={(event) => setField("slug", event.target.value)} placeholder="Generated from title when empty" /></label>
              <label className="cms-field">Year<input value={form.year} onChange={(event) => setField("year", event.target.value)} type="number" min="1900" max="2100" /></label>
              <label className="cms-field cms-field--wide">Short Description<textarea value={form.excerpt} onChange={(event) => setField("excerpt", event.target.value)} rows={3} /></label>
              <label className="cms-field cms-field--wide">Case Study Description<textarea value={form.description} onChange={(event) => setField("description", event.target.value)} rows={6} /></label>
            </div>
          </section>

          <section className="cms-editor-panel">
            <header><div><h2>Project Context</h2><p>Supporting information shown throughout the portfolio.</p></div><span>02</span></header>
            <div className="cms-form-grid">
              <label className="cms-field">Client<input value={form.client} onChange={(event) => setField("client", event.target.value)} /></label>
              <label className="cms-field">Industry<input value={form.industry} onChange={(event) => setField("industry", event.target.value)} /></label>
              <label className="cms-field">Role<input value={form.role} onChange={(event) => setField("role", event.target.value)} /></label>
              <label className="cms-field">Duration<input value={form.duration} onChange={(event) => setField("duration", event.target.value)} /></label>
              <label className="cms-field">Platform<input value={form.platform} onChange={(event) => setField("platform", event.target.value)} /></label>
              <label className="cms-field">Visibility<select value={form.visibility} onChange={(event) => setField("visibility", event.target.value as FormState["visibility"])}><option value="PUBLIC">Public</option><option value="UNLISTED">Unlisted</option><option value="PRIVATE">Private</option><option value="PASSWORD_PROTECTED">Password protected</option></select></label>
              <label className="cms-field cms-field--wide">Services<input value={form.services} onChange={(event) => setField("services", event.target.value)} placeholder="Research, UX, UI design" /></label>
              <label className="cms-field cms-field--wide">Tools<input value={form.tools} onChange={(event) => setField("tools", event.target.value)} placeholder="Figma, FigJam, Maze" /></label>
              {form.visibility === "PASSWORD_PROTECTED" && <label className="cms-field cms-field--wide">Case study password<input type="password" value={form.accessPassword} onChange={(event) => setField("accessPassword", event.target.value)} placeholder={project?.hasPassword ? "Leave blank to keep the current password" : "Enter at least 8 characters"} autoComplete="new-password" minLength={8} maxLength={256} required={!project?.hasPassword} /><small>{project?.hasPassword ? "A password is already set. Leave this blank to keep it, or enter a new password to replace it." : "Set a password before saving this project with password-protected visibility."}</small></label>}
            </div>
            <div className="cms-checkboxes"><label><input type="checkbox" checked={form.featured} onChange={(event) => setField("featured", event.target.checked)} />Featured project</label><label><input type="checkbox" checked={form.nda} onChange={(event) => setField("nda", event.target.checked)} />NDA restricted</label></div>
          </section>

          <section className="cms-editor-panel cms-case-detail-editor">
            <header><div><h2>Case Study Detail</h2><p>Controls the public detail page for this project.</p></div><span>03</span></header>
            <div className="cms-form-grid">
              <label className="cms-field cms-field--wide">Hero Eyebrow<input value={caseStudy.eyebrow} onChange={(event) => setCaseField("eyebrow", event.target.value)} placeholder="INSURTECH / PRODUCT DESIGN" /></label>
              <label className="cms-field cms-field--wide">Hero Lead<textarea value={caseStudy.lede} onChange={(event) => setCaseField("lede", event.target.value)} rows={4} /></label>
              <label className="cms-field cms-field--wide">Hero Visual URL<input value={caseStudy.heroVisualUrl} onChange={(event) => setCaseField("heroVisualUrl", event.target.value)} /></label>
              <label className="cms-upload-field">Hero Visual Upload<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadImage("hero", file); }} /><span><ImagePlus size={15} />{uploading === "hero" ? "Uploading" : "Upload hero image"}</span></label>
              <label className="cms-field cms-field--wide">Hero Visual Alt<input value={caseStudy.heroVisualAlt} onChange={(event) => setCaseField("heroVisualAlt", event.target.value)} /></label>
              <label className="cms-field cms-field--wide">Summary Heading<textarea value={caseStudy.summaryHeading} onChange={(event) => setCaseField("summaryHeading", event.target.value)} placeholder={"A CLOSER VIEW\nOF THE PROJECT."} rows={3} /></label>
              <label className="cms-field cms-field--wide">Summary Intro<textarea value={caseStudy.summaryIntro} onChange={(event) => setCaseField("summaryIntro", event.target.value)} rows={4} /></label>
              <label className="cms-field cms-field--wide">Overview<textarea value={caseStudy.overview} onChange={(event) => setCaseField("overview", event.target.value)} rows={5} /></label>
              <label className="cms-field cms-field--wide">My Contribution<textarea value={caseStudy.contribution} onChange={(event) => setCaseField("contribution", event.target.value)} rows={5} /></label>
              <label className="cms-field cms-field--wide">The Challenge<textarea value={caseStudy.challenge} onChange={(event) => setCaseField("challenge", event.target.value)} rows={5} /></label>
              <label className="cms-field cms-field--wide">Deliverables<input value={caseStudy.deliverables} onChange={(event) => setCaseField("deliverables", event.target.value)} placeholder="MOBILE FLOWS, DESIGN SYSTEM" /></label>
              <label className="cms-field cms-field--wide">Gallery Heading<textarea value={caseStudy.galleryHeading} onChange={(event) => setCaseField("galleryHeading", event.target.value)} placeholder={"SELECTED\nINTERFACES."} rows={3} /></label>
              <label className="cms-field cms-field--wide">Gallery Intro<textarea value={caseStudy.galleryIntro} onChange={(event) => setCaseField("galleryIntro", event.target.value)} rows={3} /></label>
            </div>

            <div className="cms-gallery-editor">
              <header><strong>Gallery Items</strong><button type="button" onClick={() => setCaseField("gallery", [...caseStudy.gallery, { number: String(caseStudy.gallery.length + 1).padStart(2, "0"), title: "", type: "", image: "", className: "", raw: {} }])}><Plus size={14} />Add Image</button></header>
              {caseStudy.gallery.map((item, index) => (
                <div className="cms-gallery-editor__item" key={`${item.number}-${index}`}>
                  <label className="cms-field">Number<input value={item.number} onChange={(event) => setGallery(index, { number: event.target.value })} /></label>
                  <label className="cms-field">Title<input value={item.title} onChange={(event) => setGallery(index, { title: event.target.value })} /></label>
                  <label className="cms-field">Type<input value={item.type} onChange={(event) => setGallery(index, { type: event.target.value })} /></label>
                  <label className="cms-field">Layout<select value={item.className} onChange={(event) => setGallery(index, { className: event.target.value })}><option value="">Half width</option><option value="is-wide">Full width</option></select></label>
                  <label className="cms-field cms-field--wide">Image URL<input value={item.image} onChange={(event) => setGallery(index, { image: event.target.value })} /></label>
                  <label className="cms-upload-field"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadImage(index, file); }} /><span><ImagePlus size={15} />{uploading === String(index) ? "Uploading" : "Upload image"}</span></label>
                  <button className="cms-gallery-remove" type="button" onClick={() => setCaseField("gallery", caseStudy.gallery.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={14} />Remove</button>
                </div>
              ))}
            </div>

            <div className="cms-gallery-editor cms-case-feature-editor">
              <header><strong>Product Feature</strong>{!caseStudy.feature ? <button type="button" onClick={() => setCaseField("feature", { eyebrow: "", titleLines: "", description: "", platform: "", scope: "", images: [], layout: "media-right" })}><Plus size={14} />Add Feature</button> : <button type="button" onClick={() => setCaseField("feature", null)}><Trash2 size={14} />Remove Feature</button>}</header>
              {caseStudy.feature && <div className="cms-form-grid">
                <label className="cms-field">Eyebrow<input value={caseStudy.feature.eyebrow} onChange={(event) => setCaseField("feature", { ...caseStudy.feature!, eyebrow: event.target.value })} placeholder="PRODUCT EXPERIENCE" /></label>
                <label className="cms-field">Layout<select value={caseStudy.feature.layout} onChange={(event) => setCaseField("feature", { ...caseStudy.feature!, layout: event.target.value as CaseFeature["layout"] })}><option value="media-right">Media right</option><option value="media-left">Media left</option></select></label>
                <label className="cms-field cms-field--wide">Heading<textarea value={caseStudy.feature.titleLines} onChange={(event) => setCaseField("feature", { ...caseStudy.feature!, titleLines: event.target.value })} placeholder={"FINANCIAL\nVISIBILITY."} rows={2} /></label>
                <label className="cms-field cms-field--wide">Description<textarea value={caseStudy.feature.description} onChange={(event) => setCaseField("feature", { ...caseStudy.feature!, description: event.target.value })} rows={4} /></label>
                <label className="cms-field">Platform<input value={caseStudy.feature.platform} onChange={(event) => setCaseField("feature", { ...caseStudy.feature!, platform: event.target.value })} placeholder="Mobile application" /></label>
                <label className="cms-field">Scope<input value={caseStudy.feature.scope} onChange={(event) => setCaseField("feature", { ...caseStudy.feature!, scope: event.target.value })} placeholder="Financial dashboard / Personal finance" /></label>
                <div className="cms-field cms-field--wide cms-feature-images-field">
                  <div className="cms-feature-images-field__header"><span>Images</span><button type="button" onClick={() => setCaseField("feature", { ...caseStudy.feature!, images: [...caseStudy.feature!.images, { url: "", alt: "", raw: {} }] })}><Plus size={14} />Add Image</button></div>
                  {caseStudy.feature.images.map((image, index) => <div className="cms-feature-image-item" key={`${index}-${image.url}`}>
                    <label className="cms-field">Image URL<input value={image.url} onChange={(event) => setFeature(index, { url: event.target.value })} /></label>
                    <label className="cms-field">Alt Text<input value={image.alt} onChange={(event) => setFeature(index, { alt: event.target.value })} /></label>
                    <label className="cms-upload-field"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadImage(["feature", index], file); }} /><span><ImagePlus size={15} />{uploading === `feature-${index}` ? "Uploading" : "Upload image"}</span></label>
                    <button className="cms-gallery-remove" type="button" onClick={() => setCaseField("feature", { ...caseStudy.feature!, images: caseStudy.feature!.images.filter((_, imageIndex) => imageIndex !== index) })}><Trash2 size={14} />Remove</button>
                  </div>)}
                </div>
              </div>}
            </div>

            <div className="cms-form-grid">
              <label className="cms-field cms-field--wide">Gallery Note<input value={caseStudy.galleryNote} onChange={(event) => setCaseField("galleryNote", event.target.value)} /></label>
              <label className="cms-field">Next Label<input value={caseStudy.nextLabel} onChange={(event) => setCaseField("nextLabel", event.target.value)} placeholder="NEXT CASE STUDY" /></label>
              <label className="cms-field cms-field--wide">Next Title<input value={caseStudy.nextTitle} onChange={(event) => setCaseField("nextTitle", event.target.value)} /></label>
              <label className="cms-field cms-field--wide">Next Text<textarea value={caseStudy.nextText} onChange={(event) => setCaseField("nextText", event.target.value)} rows={3} /></label>
              <label className="cms-field cms-field--wide">Next URL<input value={caseStudy.nextUrl} onChange={(event) => setCaseField("nextUrl", event.target.value)} placeholder="/case-study/project-slug" /></label>
            </div>
          </section>

          {error && <div className="cms-form-message cms-form-message--error" role="alert">
            <p>{error}</p>
            {stale && <div className="cms-conflict-actions">
              <button type="button" onClick={() => void copyDraft()} disabled={copyingDraft}>{copyingDraft ? "Copying draft" : "Copy draft JSON"}</button>
              <button type="button" onClick={downloadDraft}>Download draft JSON</button>
              <button type="button" onClick={() => void loadLatestProject()} disabled={isEditorActionDisabled("loadLatest", requestState)}>{loadingLatest ? "Loading latest" : "Load latest project"}</button>
              <small>Loading the latest version replaces this editor-owned draft. Server-controlled fields are not included in the export.</small>
            </div>}
          </div>}
          {notice && <p className="cms-form-message" role="status" aria-live="polite">{notice}</p>}
          {createdProjectId && <div className="cms-form-message" role="status" aria-live="polite">
            <p>The server-created project is ready, while this local draft still has unsaved changes.</p>
            <div className="cms-conflict-actions">
              <button type="button" onClick={downloadDraft}>Download local draft JSON</button>
              <button type="button" onClick={() => { if (confirmNavigation("the created project")) router.push(`/projects/${createdProjectId}`); }}>Open created project</button>
            </div>
          </div>}
        </form>

        {project && <footer className="cms-modern-editor-footer"><a href={`http://localhost:3100/case-study/${project.slug}`} target="_blank" rel="noreferrer"><Eye size={16} />Open public URL</a><button type="button" onClick={() => transition("delete")} disabled={isEditorActionDisabled("archive", requestState)}><Archive size={16} />Archive project</button></footer>}
      </div>
    </CmsWorkspace>
  );
}
