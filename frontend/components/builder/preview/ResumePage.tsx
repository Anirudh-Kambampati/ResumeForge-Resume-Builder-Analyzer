"use client";

import React from "react";
import { Resume } from "@/types/resume";
import { BuilderSection } from "@/store/resumeStore";
import { buildATSContactLine, type ContactType } from "@/lib/contactLinks";
import { getContactIcon } from "@/lib/contactIcons";
import { getProjectLinkInfo } from "@/lib/projectLinks";
import { formatDateRange, normalizeDate } from "@/lib/dateFormat";
import { getResumeLayout, getContactIconSize, chunkRows, getCertificationColumns } from "@/lib/resumeLayout";
import { getAppearance, getPalette } from "@/lib/resumeAppearance";
import { resumeFontStack } from "@/lib/resumeFonts";
import ResumeFontFaces from "./ResumeFontFaces";
import { hasSectionData } from "@/config/sections";
import { getTemplateStyles } from "@/config/templates";
import {
  findOptimalLayout,
  applyCompressLevel,
  type CompressLevel,
} from "@/lib/autoFitEngine";


/** Contact-row icon — same path data as the PDF renderer's ContactIconPDF. */
function ContactIconSvg({ type, sizePt, gapPt, color }: { type: ContactType; sizePt: number; gapPt: number; color: string }) {
  const icon = getContactIcon(type);
  return (
    <svg
      viewBox={icon.viewBox}
      aria-hidden="true"
      focusable="false"
      style={{ width: `${sizePt}pt`, height: `${sizePt}pt`, marginRight: `${gapPt}pt`, flexShrink: 0, display: "block" }}
    >
      {icon.paths.map((d, i) =>
        icon.mode === "stroke" ? (
          <path key={i} d={d} fill="none" stroke={color} strokeWidth={icon.strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path key={i} d={d} fill={color} />
        )
      )}
    </svg>
  );
}

type Props = {
  resume: Resume;
  selectedSection: BuilderSection;
  /** When provided, uses this pre-computed compress level instead of auto-detecting. */
  compressLevel?: CompressLevel;
};

export default function ResumePage({ resume, selectedSection, compressLevel }: Props) {
  const highlight = (section: BuilderSection) =>
    selectedSection === section
      ? "ring-2 ring-marker rounded-sm transition-all duration-200 print:ring-0 print:outline-none"
      : "";

  // Auto-fit: find the optimal compress level if not provided externally
  const autoFit = React.useMemo(
    () => (compressLevel !== undefined ? null : findOptimalLayout(resume)),
    [resume, compressLevel]
  );

  // Use provided compressLevel, auto-detected level, or 0
  const effectiveCompress =
    compressLevel ?? autoFit?.level ?? 0;

  const T = getTemplateStyles(resume.template);

  // User-chosen fonts per role and text palette (shared with the PDF)
  const appearance = getAppearance(resume);
  const C = getPalette(appearance.darkness);
  const headingFont = resumeFontStack(appearance.headingFont);
  const subheadingFont = resumeFontStack(appearance.subheadingFont);
  const bodyFont = resumeFontStack(appearance.bodyFont);

  // Get base layout and apply compression
  const baseL = getResumeLayout(resume);
  const L = React.useMemo(
    () => applyCompressLevel(baseL, effectiveCompress),
    [baseL, effectiveCompress]
  );

  // Whether word-wrap optimization (level 6+) is active
  const useBalanceWrap = effectiveCompress >= 6;

  const pt = (v: number) => `${v}pt`;

  // Balanced word wrapping style — applied at level 6+
  const balanceWrap: React.CSSProperties = useBalanceWrap
    ? { overflowWrap: "break-word", textWrap: "balance" }
    : {};



  const profile = resume.profile || {};
  const atsContact = buildATSContactLine(profile);
  const titleLine = (profile.titles || []).filter(Boolean).join(" | ");

  // ============================================================
  // Section heading renderer
  // ============================================================
  const sectionHeading = (label: string) => {
    const textTransform = T.sectionHeaderTransform === "uppercase" ? "uppercase" : "none";
    const hasBorder = T.sectionHeaderBorderWidth > 0;
    return (
      <h2
        style={{
          fontFamily: headingFont,
          color: C.textPrimary,
          fontSize: pt(L.sectionHeaderFontSize),
          fontWeight: T.sectionHeaderFontWeight,
          letterSpacing: T.sectionHeaderLetterSpacing,
          borderBottomWidth: hasBorder ? T.sectionHeaderBorderWidth : 0,
          borderBottomStyle: hasBorder ? "solid" : "none",
          borderBottomColor: C.divider,
          paddingBottom: hasBorder ? pt(L.sectionHeaderPaddingBottom) : 0,
          marginBottom: pt(L.sectionHeaderMarginBottom),
          marginTop: "0px",
          textTransform: textTransform as "uppercase" | "none",
        }}
      >
        {label}
      </h2>
    );
  };

  // ============================================================
  // Bullet component (shared structure with PDF)
  // ============================================================
  const Bullets = ({ items: bulletItems }: { items: string[] }) => (
    <div style={{ marginTop: pt(L.bulletListMarginTop) }}>
      {bulletItems.filter(Boolean).map((item, index) => (
        <div
          key={index}
          style={{ display: "flex", flexDirection: "row", marginBottom: pt(L.bulletGap) }}
        >
          <span
            style={{
              display: "inline-block",
              width: pt(L.bulletListPaddingLeft * 0.45),
              fontSize: pt(L.bulletFontSize),
              color: C.textMuted,
            }}
          >
            {"\u2022"}
          </span>
          <span
            style={{
              flex: 1,
              fontSize: pt(L.bulletFontSize),
              lineHeight: String(L.bulletLineHeight),
              color: C.textBody,
              ...balanceWrap,
            }}
          >
            {item}
          </span>
        </div>
      ))}
    </div>
  );

  // ============================================================
  // Section component (shared structure with PDF)
  // ============================================================
  const SectionContainer = ({
    label,
    section,
    children,
  }: {
    label: string;
    section: BuilderSection;
    children: React.ReactNode;
  }) => (
    <section className={highlight(section)} style={{ marginTop: pt(L.sectionMarginTop) }}>
      {sectionHeading(label)}
      {children}
    </section>
  );

  // ============================================================
  // Section renderer — exactly matches PDF SectionRenderer
  // ============================================================
  const renderSection = (sectionId: string) => {
    const NDASH = " \u2013 ";
    const SEP = " \u2014 ";

    // ---- EXPERIENCE ----
    if (sectionId === "Experience") {
      const items = (resume.experience || []).filter((item) => item.enabled);
      if (items.length === 0) return null;
      return (
        <SectionContainer label="Experience" section="Experience">
          {items.map((item, idx) => (
            <div
              key={item.id}
              style={{ marginTop: idx > 0 ? pt(L.entryGap) : "0px" }}
            >
              {/* Title + Date */}
              <div
                className="flex justify-between items-baseline"
                style={{ fontFamily: subheadingFont, fontSize: pt(L.entrySubtitleFontSize) }}
              >
                <span style={{ fontWeight: T.entryTitleFontWeight, color: C.textPrimary }}>
                  {item.role}
                </span>
                <span
                  className="font-medium text-right whitespace-nowrap"
                  style={{ fontSize: pt(L.entryMetaFontSize), marginLeft: "8px", color: C.textTertiary }}
                >
                  {formatDateRange(item.startDate, item.endDate, item.currentlyWorking)}
                </span>
              </div>
              {/* Company + Location */}
              <div
                style={{
                  fontFamily: subheadingFont,
                  color: C.textSecondary,
                  fontWeight: T.entrySubtitleFontWeight,
                  fontSize: pt(L.entryMetaFontSize),
                }}
              >
                {item.company}{item.location ? `, ${item.location}` : ""}
              </div>
              {/* Bullets */}
              {item.bullets && item.bullets.length > 0 && (
                <Bullets items={item.bullets} />
              )}
            </div>
          ))}
        </SectionContainer>
      );
    }

    // ---- EDUCATION ----
    if (sectionId === "Education") {
      const items = (resume.education || []).filter((item) => item.enabled);
      if (items.length === 0) return null;
      return (
        <SectionContainer label="Education" section="Education">
          {items.map((item, idx) => {
            let degreeStr = item.degree;
            if (item.field && !item.degree.toLowerCase().includes(item.field.toLowerCase())) {
              degreeStr += ` in ${item.field}`;
            }
            return (
              <div
                key={item.id}
                style={{ marginTop: idx > 0 ? pt(L.entryGap) : "0px" }}
              >
                {/* Degree + Date */}
                <div
                  className="flex justify-between items-baseline"
                  style={{ fontFamily: subheadingFont, fontSize: pt(L.entrySubtitleFontSize) }}
                >
                  <span style={{ fontWeight: T.entryTitleFontWeight, color: C.textPrimary }}>
                    {degreeStr}
                  </span>
                  <span
                    className="font-medium text-right whitespace-nowrap"
                    style={{ fontSize: pt(L.entryMetaFontSize), marginLeft: "8px", color: C.textTertiary }}
                  >
                    {formatDateRange(item.startDate, item.endDate)}
                  </span>
                </div>
                {/* Institution + GPA */}
                <div
                  style={{
                    fontFamily: subheadingFont,
                    color: C.textSecondary,
                    fontWeight: T.entrySubtitleFontWeight,
                    fontSize: pt(L.entryMetaFontSize),
                }}
              >
                {item.institution}{item.grade ? `${SEP}${item.grade}` : ""}
              </div>
            </div>
            );
          })}
        </SectionContainer>
      );
    }

    // ---- PROJECTS ----
    if (sectionId === "Projects") {
      const items = (resume.projects || []).filter((item) => item.enabled);
      if (items.length === 0) return null;
      return (
        <SectionContainer label="Projects" section="Projects">
          {items.map((item, idx) => {
            const linkInfo = getProjectLinkInfo(item.link);
            return (
              <div
                key={item.id}
                style={{ marginTop: idx > 0 ? pt(L.entryGap) : "0px" }}
              >
                {/* Project Name | Technologies + Link */}
                <div className="flex justify-between items-baseline" style={{ fontFamily: subheadingFont, fontSize: pt(L.entrySubtitleFontSize) }}>
                  <span>
                    <span style={{ fontWeight: T.entryTitleFontWeight, color: C.textPrimary }}>
                      {item.title}
                    </span>
                    {item.technologies && item.technologies.length > 0 && (
                      <span
                        style={{ color: C.textSecondary, fontWeight: 400, fontSize: pt(L.entryMetaFontSize) }}
                      >
                        {" | "}{item.technologies.join(", ")}
                      </span>
                    )}
                  </span>
                  {linkInfo && (
                    <a
                      href={linkInfo.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ fontSize: pt(L.entryMetaFontSize), marginLeft: "6px", textDecoration: "none", color: C.textTertiary }}
                    >
                      {linkInfo.label}
                    </a>
                  )}
                </div>
                {/* Bullets */}
                {item.bullets && item.bullets.length > 0 && (
                  <Bullets items={item.bullets} />
                )}
              </div>
            );
          })}
        </SectionContainer>
      );
    }

    // ---- RESEARCH ----
    if (sectionId === "Research") {
      const items = (resume.research || []).filter((item) => item.enabled);
      if (items.length === 0) return null;
      return (
        <SectionContainer label="Research" section="Research">
          {items.map((item, idx) => (
            <div
              key={item.id}
              style={{ marginTop: idx > 0 ? pt(L.entryGap) : "0px" }}
            >
              {/* Title + Date */}
              <div className="flex justify-between items-baseline" style={{ fontFamily: subheadingFont, fontSize: pt(L.entrySubtitleFontSize) }}>
                <div>
                  <span style={{ fontWeight: T.entryTitleFontWeight, color: C.textPrimary }}>
                    {item.title}
                  </span>
                  {item.institution && (
                    <div
                      style={{ color: C.textSecondary, fontWeight: T.entrySubtitleFontWeight, fontSize: pt(L.entryMetaFontSize) }}
                    >
                      {item.institution}
                      {item.advisor ? ` \u2014 Advisor: ${item.advisor}` : ""}
                    </div>
                  )}
                </div>
                <span
                  className="font-medium text-right whitespace-nowrap"
                  style={{ fontSize: pt(L.entryMetaFontSize), marginLeft: "8px", color: C.textTertiary }}
                >
                  {normalizeDate(item.duration)}
                </span>
              </div>
              {/* Bullets */}
              {item.bullets && item.bullets.filter(Boolean).length > 0 && (
                <Bullets items={item.bullets} />
              )}
            </div>
          ))}
        </SectionContainer>
      );
    }

    // ---- PUBLICATIONS ----
    if (sectionId === "Publications") {
      const items = (resume.publications || []).filter((item) => item.enabled);
      if (items.length === 0) return null;
      return (
        <SectionContainer label="Publications" section="Publications">
          {items.map((item, idx) => (
            <div
              key={item.id}
              style={{ marginTop: idx > 0 ? pt(L.entryGap) : "0px" }}
            >
              <div className="flex justify-between" style={{ fontFamily: subheadingFont, fontSize: pt(L.entrySubtitleFontSize) }}>
                <div>
                  <span style={{ fontWeight: T.entryTitleFontWeight, color: C.textPrimary }}>
                    {item.title}
                  </span>
                  {item.authors && (
                    <div
                      style={{ color: C.textSecondary, fontWeight: T.entrySubtitleFontWeight, fontSize: pt(L.entryMetaFontSize) }}
                    >
                      {item.authors}
                    </div>
                  )}
                  <div
                    style={{ color: C.textSecondary, fontWeight: 400, fontSize: pt(L.entryMetaFontSize) }}
                  >
                    {item.venue}
                    {item.doi ? ` \u2014 ${item.doi}` : ""}
                  </div>
                </div>
                {item.date && (
                  <span
                    className="font-medium text-right whitespace-nowrap"
                    style={{ fontSize: pt(L.entryMetaFontSize), marginLeft: "8px", color: C.textTertiary }}
                  >
                    {normalizeDate(item.date)}
                  </span>
                )}
              </div>
              {item.description && (
                <div
                  style={{
                    fontFamily: bodyFont,
                    color: C.textBody,
                    fontSize: pt(L.bodyTextFontSize),
                    lineHeight: String(L.bodyTextLineHeight),
                    marginTop: pt(L.bodyTextMarginTop),
                    ...balanceWrap,
                  }}
                >
                  {item.description}
                </div>
              )}
            </div>
          ))}
        </SectionContainer>
      );
    }

    // ---- SKILLS ----
    if (sectionId === "Skills") {
      const active = (resume.skills || []).filter(
        (item) => item.title?.trim() && item.items?.length > 0
      );
      if (active.length === 0) return null;
      return (
        <SectionContainer label="Skills" section="Skills">
          <div style={{ marginTop: pt(L.skillsMarginTop) }}>
            {active.map((item) => (
              <div
                key={item.id}
                style={{
                  fontSize: pt(L.skillsItemFontSize),
                  lineHeight: String(L.skillsItemLineHeight),
                  marginBottom: pt(L.skillsItemMarginBottom),
                }}
              >
                <span style={{ fontWeight: T.entryTitleFontWeight, color: C.textPrimary }}>
                  {item.title}:
                </span>{" "}
                <span style={{ color: C.textBody }}>
                  {[...new Set(item.items.filter(Boolean))].join(", ")}
                </span>
              </div>
            ))}
          </div>
        </SectionContainer>
      );
    }

    // ---- ACHIEVEMENTS ----
    if (sectionId === "Achievements") {
      const items = (resume.achievements || []).filter(
        (item) => item.enabled && (item.title || item.description)
      );
      if (items.length === 0) return null;
      return (
        <SectionContainer label="Achievements" section="Achievements">
          {items.map((item) => (
            <div
              key={item.id}
              style={{
                display: "flex",
                flexDirection: "row",
                marginBottom: pt(L.achievementsItemMarginBottom),
              }}
            >
              <span
                style={{
                  display: "inline-block",
                  width: pt(L.bulletListPaddingLeft * 0.45),
                  fontSize: pt(L.bulletFontSize),
                  color: C.textMuted,
                }}
              >
                {"\u2022"}
              </span>
              <span
                style={{
                  flex: 1,
                  fontSize: pt(L.bulletFontSize),
                  lineHeight: String(L.bulletLineHeight),
                  color: C.textBody,
                  ...balanceWrap,
                }}
              >
                {item.title}
                {item.title && item.description ? " \u2014 " : ""}
                {item.description || ""}
              </span>
            </div>
          ))}
        </SectionContainer>
      );
    }

    // ---- CERTIFICATIONS (two columns, filled row by row) ----
    if (sectionId === "Certifications") {
      const items = (resume.certifications || []).filter((item) => item.enabled);
      if (items.length === 0) return null;
      return (
        <SectionContainer label="Certifications" section="Certifications">
          {chunkRows(items, getCertificationColumns(items.length)).map((row) => (
            <div
              key={row[0].id}
              style={{ display: "flex", marginBottom: pt(L.certificationsGap * 0.4) }}
            >
              {Array.from({ length: getCertificationColumns(items.length) }, (_, col) => {
                const item = row[col];
                return (
                  <div
                    key={col}
                    style={{
                      flex: "1 1 0",
                      minWidth: 0,
                      marginRight: col < getCertificationColumns(items.length) - 1 ? pt(L.certificationsColumnGap) : 0,
                      fontSize: pt(L.certificationsItemFontSize),
                      lineHeight: String(L.certificationsItemLineHeight),
                      color: C.textBody,
                    }}
                  >
                    {item && (
                      <>
                        <span style={{ fontWeight: T.entryTitleFontWeight, color: C.textPrimary }}>
                          {item.title}
                        </span>
                        {item.issuer ? ` \u2014 ${item.issuer}` : ""}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </SectionContainer>
      );
    }

    // ---- LANGUAGES ----
    if (sectionId === "Languages") {
      const items = (resume.languages || []).filter(
        (item) => item.enabled && (item.name || item.proficiency)
      );
      if (items.length === 0) return null;
      return (
        <SectionContainer label="Languages" section="Languages">
          <div
            className="flex flex-wrap"
            style={{ marginTop: pt(L.languagesMarginTop) }}
          >
            {items.map((lang) => (
              <div
                key={lang.id}
                style={{
                  fontSize: pt(L.languagesItemFontSize),
                  lineHeight: String(L.languagesItemLineHeight),
                  marginRight: pt(L.languagesGap),
                  marginBottom: pt(L.languagesGap * 0.3),
                }}
              >
                {lang.name && (
                  <span style={{ fontWeight: T.entryTitleFontWeight, color: C.textPrimary }}>
                    {lang.name}
                  </span>
                )}
                {lang.name && lang.proficiency ? ": " : null}
                {lang.proficiency && (
                  <span className="italic" style={{ color: C.textSecondary }}>{lang.proficiency}</span>
                )}
              </div>
            ))}
          </div>
        </SectionContainer>
      );
    }

    return null;
  };

  // ============================================================
  // Render
  // ============================================================
  const sectionsToRender = (resume.sectionOrder || []).filter((section) =>
    hasSectionData(resume, section)
  );

  return (
    <article
      id="resume-page"
      className={`
        w-[794px] min-h-[1123px] bg-paper text-ink
        shadow-2xl print:shadow-none print:w-full print:max-w-full print:min-h-0 print:bg-paper print:text-ink
      `}
      style={{ padding: pt(L.pagePadding), fontFamily: bodyFont }}
    >
      <ResumeFontFaces />

      {/* HEADER */}
      {/* flex-col so header margins add up like react-pdf's instead of collapsing */}
      <header
        className={`flex flex-col text-center ${highlight("Profile")}`}
        style={{ paddingBottom: pt(L.headerPaddingBottom) }}
      >
        {/* Name → Titles → Contact */}
        <h1
          style={{
            fontSize: pt(L.nameFontSize * T.nameSizeMultiplier),
            fontFamily: headingFont,
            fontWeight: T.nameFontWeight,
            lineHeight: String(L.nameLineHeight),
            color: C.textPrimary,
            marginBottom: pt(L.nameMarginBottom),
          }}
        >
          {profile.fullName || "Your Full Name"}
        </h1>

        {titleLine && (
          <p
            style={{
              fontSize: pt(L.titleFontSize),
              fontFamily: subheadingFont,
              fontWeight: T.titleFontWeight,
              lineHeight: String(L.titleLineHeight),
              letterSpacing: pt(T.titleLetterSpacing),
              color: C.textBody,
              marginTop: pt(L.titleMarginTop),
              marginBottom: pt(L.titleMarginBottom),
            }}
          >
            {titleLine}
          </p>
        )}

        {atsContact.length > 0 && (
          <div
            className="flex flex-wrap justify-center items-center"
            style={{
              fontSize: pt(L.contactFontSize),
              lineHeight: String(L.contactLineHeight),
              color: C.textBody,
              columnGap: pt(L.contactItemGap),
              rowGap: pt(L.contactRowGap),
              marginTop: titleLine ? 0 : pt(L.titleMarginTop),
            }}
          >
            {atsContact.map((entry, idx) => {
              const content = (
                <>
                  <ContactIconSvg type={entry.type} sizePt={getContactIconSize(L)} gapPt={L.contactIconGap} color={C.textBody} />
                  <span>{entry.display}</span>
                </>
              );
              return entry.href ? (
                <a
                  key={idx}
                  href={entry.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center"
                  style={{ textDecoration: "none", color: C.textBody }}
                >
                  {content}
                </a>
              ) : (
                <span key={idx} className="inline-flex items-center">
                  {content}
                </span>
              );
            })}
          </div>
        )}
      </header>

      {/* PROFESSIONAL SUMMARY */}
      {resume.summary?.enabled && resume.summary.text?.trim() && (
        <section className={highlight("Profile")} style={{ marginTop: pt(L.sectionMarginTop) }}>
          {sectionHeading("Summary")}
          <p
            style={{
              color: C.textBody,
              fontSize: pt(L.bodyTextFontSize),
              lineHeight: String(L.bodyTextLineHeight),
              ...balanceWrap,
            }}
          >
            {resume.summary.text}
          </p>
        </section>
      )}

      {/* SECTIONS */}
      <div style={{ color: C.textPrimary }}>
        {sectionsToRender.map((section) => (
          <div key={section}>{renderSection(section)}</div>
        ))}
      </div>
    </article>
  );
}
