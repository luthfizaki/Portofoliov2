import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import test from "node:test";
import { initialCaseStudy, initialState, savePayload, type EditableProject } from "./project-editor-content";

type Block = NonNullable<EditableProject["blocks"]>[number];

function block(type: string, content: Record<string, unknown>, overrides: Partial<Block> = {}): Block {
  return {
    id: `${type}-1`, type, title: type, content, sortOrder: 0, isVisible: true, layoutVariant: null,
    desktop: true, tablet: true, mobile: true, background: null, animation: null, ...overrides,
  };
}

function project(overrides: Partial<EditableProject> = {}): EditableProject {
  return {
    id: "project-1", title: "Sample project", slug: "sample-project", excerpt: "Short description", description: null,
    client: null, industry: null, year: 2026, role: null, duration: null, platform: null, services: [], tools: [],
    featured: false, nda: false, visibility: "PUBLIC", status: "PUBLISHED", updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const archiveProject = project({ blocks: [block("archive", { category: "PRODUCT DESIGN", output: "MOBILE APP", linkUrl: "" })] });

const caseStudyProject = project({
  featured: true,
  blocks: [
    block("CASE_HERO", { eyebrow: "INSURTECH", lede: "Lead", heroVisualUrl: "/hero.png", heroVisualAlt: "Hero", analyticsId: "hero-a" }),
    block("CASE_SUMMARY", { heading: "ONE\nTWO", intro: "Intro", overview: "Overview", contribution: "Contribution", challenge: "Challenge", deliverables: ["FLOWS", "PROTOTYPE"] }, { sortOrder: 1 }),
    block("CASE_GALLERY", { heading: "SCREENS", intro: "", note: "", items: [{ number: "01", title: "First", type: "MOBILE", image: "/1.png", className: "is-wide", crop: "top" }] }, { sortOrder: 2 }),
    block("CASE_FEATURE", { eyebrow: "FEATURE", titleLines: ["A", "B"], description: "Text", platform: "Mobile", scope: "UI", images: [{ url: "/f.png", alt: "F", crop: "left" }], layout: "media-left" }, { sortOrder: 3 }),
    block("CASE_NEXT", { label: "NEXT", title: "Other project", text: "Text", url: "/case-study/other" }, { sortOrder: 4 }),
  ],
});

/** Runs a request body through the API's own DTO, with the pipe options from backend-api/src/server.ts. */
async function acceptedByApi(body: unknown) {
  const requireFromApi = createRequire(join(__dirname, "../../backend-api/package.json"));
  requireFromApi("reflect-metadata");
  const { ValidationPipe } = requireFromApi("@nestjs/common");
  const { ProjectFieldsDto } = requireFromApi("./src/projects/dto/project.dto.ts");
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  try {
    return await pipe.transform(JSON.parse(JSON.stringify(body)), { type: "body", metatype: ProjectFieldsDto });
  } catch (error) {
    const response = (error as { getResponse?: () => unknown }).getResponse?.() ?? error;
    assert.fail(`The API rejected the save request: ${JSON.stringify(response)}`);
  }
}

test("the API accepts the save request of an existing case study", async () => {
  const body = savePayload(caseStudyProject, initialState(caseStudyProject), initialCaseStudy(caseStudyProject));
  const accepted = await acceptedByApi(body);

  assert.deepEqual(accepted.blocks.map((item: { type: string }) => item.type), ["CASE_HERO", "CASE_SUMMARY", "CASE_GALLERY", "CASE_FEATURE", "CASE_NEXT"]);
  assert.equal(accepted.expectedUpdatedAt, caseStudyProject.updatedAt);
});

test("the API accepts the save request of a new project and of an archive project", async () => {
  const created = await acceptedByApi(savePayload(undefined, { ...initialState(), title: "New project" }, initialCaseStudy()));
  const archived = await acceptedByApi(savePayload(archiveProject, initialState(archiveProject), initialCaseStudy(archiveProject)));

  assert.ok(Array.isArray(created.blocks));
  assert.ok(Array.isArray(archived.blocks));
});
