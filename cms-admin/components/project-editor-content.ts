import { preserveUnknownFields } from "./project-editor-state";

export type GalleryItem = { number: string; title: string; type: string; image: string; className: string; raw: Record<string, unknown> };
export type CaseFeatureImage = { url: string; alt: string; raw: Record<string, unknown> };
export type CaseFeature = { eyebrow: string; titleLines: string; description: string; platform: string; scope: string; images: CaseFeatureImage[]; layout: "media-left" | "media-right" };
export type CaseStudyState = {
  eyebrow: string; lede: string; heroVisualUrl: string; heroVisualAlt: string;
  summaryHeading: string; summaryIntro: string; overview: string; contribution: string; challenge: string; deliverables: string;
  galleryHeading: string; galleryIntro: string; galleryNote: string; gallery: GalleryItem[];
  feature: CaseFeature | null;
  nextLabel: string; nextTitle: string; nextText: string; nextUrl: string;
};

type ProjectBlock = {
  id: string; type: string; title: string | null; content: Record<string, unknown>; sortOrder: number; isVisible: boolean;
  layoutVariant: string | null; desktop: boolean; tablet: boolean; mobile: boolean; background: string | null; animation: string | null;
};

export type EditableProject = {
  id: string; title: string; slug: string; excerpt: string | null; description: string | null;
  client: string | null; industry: string | null; year: number | null; role: string | null;
  duration: string | null; platform: string | null; services: string[]; tools: string[];
  featured: boolean; nda: boolean; visibility: "PUBLIC" | "UNLISTED" | "PASSWORD_PROTECTED" | "PRIVATE"; status: string;
  hasPassword?: boolean;
  updatedAt: string;
  blocks?: ProjectBlock[];
};

export type FormState = {
  title: string; slug: string; excerpt: string; description: string; client: string; industry: string;
  year: string; role: string; duration: string; platform: string; services: string; tools: string;
  featured: boolean; nda: boolean; visibility: EditableProject["visibility"]; status: string;
  accessPassword: string;
};

function block(project: EditableProject | undefined, type: string) {
  return project?.blocks?.find((item) => item.type === type)?.content ?? {};
}

function hasBlock(project: EditableProject | undefined, type: string) {
  return project?.blocks?.some((item) => item.type === type) ?? false;
}

function stringValue(value: unknown, fallback = "") {
  return typeof value === "string" ? value : fallback;
}

function galleryValue(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item, index) => {
    const record = item && typeof item === "object" ? item as Record<string, unknown> : {};
    return {
      number: stringValue(record.number, String(index + 1).padStart(2, "0")),
      title: stringValue(record.title),
      type: stringValue(record.type),
      image: stringValue(record.image),
      className: stringValue(record.className),
      raw: { ...record },
    };
  });
}

function caseFeatureValue(value: unknown): CaseFeature | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const images = Array.isArray(record.images)
    ? record.images.map((item) => {
      if (!item || typeof item !== "object") return null;
      const image = item as Record<string, unknown>;
      const url = stringValue(image.url).trim();
      return { url, alt: stringValue(image.alt).trim(), raw: { ...image } };
    }).filter((item): item is CaseFeatureImage => item !== null)
    : [];
  const normalizedImages = images.length
    ? images
    : Array.from(new Set([record.image, record.imageUrl, record.visualUrl].map((item) => stringValue(item).trim()).filter(Boolean))).map((url) => ({ url, alt: stringValue(record.visualAlt, stringValue(record.imageAlt, stringValue(record.alt))).trim(), raw: {} }));
  return {
    eyebrow: stringValue(record.eyebrow),
    titleLines: Array.isArray(record.titleLines) ? record.titleLines.filter((item): item is string => typeof item === "string").join("\n") : stringValue(record.titleLines),
    description: stringValue(record.description),
    platform: stringValue(record.platform),
    scope: stringValue(record.scope),
    images: normalizedImages,
    layout: stringValue(record.layout) === "media-left" ? "media-left" : "media-right",
  };
}

export function initialState(project?: EditableProject): FormState {
  return {
    title: project?.title ?? "", slug: project?.slug ?? "", excerpt: project?.excerpt ?? "", description: project?.description ?? "",
    client: project?.client ?? "", industry: project?.industry ?? "", year: project?.year?.toString() ?? "", role: project?.role ?? "",
    duration: project?.duration ?? "", platform: project?.platform ?? "", services: project?.services.join(", ") ?? "", tools: project?.tools.join(", ") ?? "",
    featured: project?.featured ?? false, nda: project?.nda ?? false, visibility: project?.visibility ?? "PUBLIC", status: project?.status ?? "DRAFT",
    accessPassword: "",
  };
}

/** Shows only what is stored for this project. A missing field stays empty, so nothing gets saved that nobody entered. */
export function initialCaseStudy(project?: EditableProject): CaseStudyState {
  const hero = block(project, "CASE_HERO");
  const legacyHero = block(project, "HERO");
  const summary = block(project, "CASE_SUMMARY");
  const gallery = block(project, "CASE_GALLERY");
  const next = block(project, "CASE_NEXT");
  return {
    eyebrow: stringValue(hero.eyebrow),
    lede: stringValue(hero.lede),
    heroVisualUrl: stringValue(hero.heroVisualUrl, stringValue(legacyHero.imageUrl)),
    heroVisualAlt: stringValue(hero.heroVisualAlt, stringValue(legacyHero.imageAlt)),
    summaryHeading: stringValue(summary.heading),
    summaryIntro: stringValue(summary.intro),
    overview: stringValue(summary.overview),
    contribution: stringValue(summary.contribution),
    challenge: stringValue(summary.challenge),
    deliverables: Array.isArray(summary.deliverables) ? summary.deliverables.join(", ") : "",
    galleryHeading: stringValue(gallery.heading),
    galleryIntro: stringValue(gallery.intro),
    galleryNote: stringValue(gallery.note),
    gallery: galleryValue(gallery.items),
    feature: hasBlock(project, "CASE_FEATURE") ? caseFeatureValue(block(project, "CASE_FEATURE")) : null,
    nextLabel: stringValue(next.label),
    nextTitle: stringValue(next.title),
    nextText: stringValue(next.text),
    nextUrl: stringValue(next.url),
  };
}

export function asPayload(state: FormState, includeAccessPassword = true) {
  const text = (value: string) => value.trim() || undefined;
  const tags = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean);
  return {
    title: state.title.trim(), slug: text(state.slug), excerpt: text(state.excerpt), description: text(state.description),
    client: text(state.client), industry: text(state.industry), year: state.year ? Number(state.year) : undefined,
    role: text(state.role), duration: text(state.duration), platform: text(state.platform), services: tags(state.services),
    tools: tags(state.tools), featured: state.featured, nda: state.nda, visibility: state.visibility,
    ...(includeAccessPassword && state.visibility === "PASSWORD_PROTECTED" && state.accessPassword ? { accessPassword: state.accessPassword } : {}),
  };
}

function recordValue(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function blockPayload(project: EditableProject | undefined, type: string, defaults: { title: string; sortOrder: number }, content: Record<string, unknown>) {
  const current = project?.blocks?.find((item) => item.type === type);
  return {
    type,
    title: current?.title ?? defaults.title,
    sortOrder: current?.sortOrder ?? defaults.sortOrder,
    isVisible: current?.isVisible ?? true,
    ...(current?.layoutVariant ? { layoutVariant: current.layoutVariant } : {}),
    desktop: current?.desktop ?? true,
    tablet: current?.tablet ?? true,
    mobile: current?.mobile ?? true,
    ...(current?.background ? { background: current.background } : {}),
    ...(current?.animation ? { animation: current.animation } : {}),
    content,
  };
}

/**
 * A stored field is always sent, so clearing it works. A field that was never stored is
 * sent only once it has a value; until then the public page keeps using its own fallback.
 */
function editedContent(stored: Record<string, unknown>, fields: Record<string, string | unknown[]>) {
  const content = { ...stored };
  for (const [key, value] of Object.entries(fields)) {
    const isStored = Array.isArray(value) ? Array.isArray(stored[key]) : typeof stored[key] === "string";
    const isFilled = Array.isArray(value) ? value.length > 0 : value.trim() !== "";
    if (isStored || isFilled) content[key] = value;
  }
  return content;
}

export function blocksPayload(project: EditableProject | undefined, state: CaseStudyState) {
  const deliverables = state.deliverables.split(",").map((item) => item.trim()).filter(Boolean);
  const hero = recordValue(block(project, "CASE_HERO"));
  const summary = recordValue(block(project, "CASE_SUMMARY"));
  const gallery = recordValue(block(project, "CASE_GALLERY"));
  const next = recordValue(block(project, "CASE_NEXT"));
  const feature = recordValue(block(project, "CASE_FEATURE"));
  return [
    blockPayload(project, "CASE_HERO", { title: "Case Study Hero", sortOrder: 0 }, editedContent(hero, { eyebrow: state.eyebrow, lede: state.lede, heroVisualUrl: state.heroVisualUrl, heroVisualAlt: state.heroVisualAlt })),
    blockPayload(project, "CASE_SUMMARY", { title: "Project Summary", sortOrder: 1 }, editedContent(summary, { heading: state.summaryHeading, intro: state.summaryIntro, overview: state.overview, contribution: state.contribution, challenge: state.challenge, deliverables })),
    blockPayload(project, "CASE_GALLERY", { title: "UI Gallery", sortOrder: 2 }, editedContent(gallery, { heading: state.galleryHeading, intro: state.galleryIntro, note: state.galleryNote, items: state.gallery.map((item) => preserveUnknownFields(item.raw, { number: item.number, title: item.title, type: item.type, image: item.image, className: item.className })) })),
    ...(state.feature ? [blockPayload(project, "CASE_FEATURE", { title: "Product Feature", sortOrder: 3 }, {
      ...feature,
      ...state.feature,
      titleLines: state.feature.titleLines.split("\n").map((line) => line.trim()).filter(Boolean),
      images: state.feature.images.map((image) => preserveUnknownFields(image.raw, { url: image.url, alt: image.alt })),
    })] : hasBlock(project, "CASE_FEATURE") ? [{ type: "CASE_FEATURE", content: {}, delete: true }] : []),
    blockPayload(project, "CASE_NEXT", { title: "Next Case Study", sortOrder: state.feature ? 4 : 3 }, editedContent(next, { label: state.nextLabel, title: state.nextTitle, text: state.nextText, url: state.nextUrl })),
  ].filter((item) => "delete" in item || Object.keys(item.content).length > 0);
}

/** Request body for creating or updating a project. The API only accepts `blocks` as a plain array. */
export function savePayload(project: EditableProject | undefined, form: FormState, caseStudy: CaseStudyState) {
  return {
    ...asPayload(form),
    blocks: blocksPayload(project, caseStudy),
    ...(project?.updatedAt ? { expectedUpdatedAt: project.updatedAt } : {}),
  };
}
