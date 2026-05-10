// app/(app)/app/editor/[id]/page.tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Page, Layout, Card, Button, ButtonGroup, Badge, Text, TextField,
  Select, InlineStack, BlockStack, Thumbnail, Banner, Spinner,
  ActionList, Popover, DropZone, Modal, InlineGrid, Box,
  RangeSlider, Checkbox, Divider, Toast, Frame,
} from "@shopify/polaris";
import {
  ArrowLeftIcon, SaveIcon, DeleteIcon, DragHandleIcon,
  ImageIcon, LinkIcon, ResetIcon,
} from "@shopify/polaris-icons";

type Slide = {
  id?: string; order: number; imageUrl?: string | null;
  link?: string | null; linkTarget?: string; alt?: string | null;
  caption?: string | null; fit?: string; position?: string;
  adjustments?: { brightness: number; contrast: number; saturation: number; blur: number };
  _localUrl?: string; // for previewing before upload
};

type Slideshow = {
  id: string; name: string; layout: string; status: string;
  tag?: string; accent: string; font: string;
  goLiveAt?: string | null; expireAt?: string | null;
  settings: Record<string, unknown>;
  slides: Slide[];
};

const LAYOUTS = [
  { value: "MARQUEE", label: "Marquee Scroll" },
  { value: "FULLSCREEN", label: "Fullscreen Hero" },
  { value: "FILMSTRIP", label: "Film Strip" },
  { value: "MOSAIC", label: "Mosaic Grid" },
  { value: "CAROUSEL", label: "Card Carousel" },
  { value: "LOGOBAND", label: "Logo Band" },
];

const TRANSITIONS = [
  { value: "fade", label: "Fade" },
  { value: "slide", label: "Slide" },
  { value: "zoom", label: "Zoom" },
  { value: "curtain", label: "Curtain" },
];

const ACCENT_COLORS = [
  "#6f5ef0","#0fba81","#f0a818","#e84040","#3b82f6","#ec4899","#14b8a6","#111111",
];

export default function EditorPage({ params }: { params: { id: string } }) {
  const [ss, setSs] = useState<Slideshow | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);
  const [editSlideIdx, setEditSlideIdx] = useState<number | null>(null);
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const dragItem = useRef<number | null>(null);
  const dragOver = useRef<number | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`/api/slideshows/${params.id}`);
      const data = await res.json();
      setSs(data.slideshow);
      setScheduleEnabled(!!data.slideshow.goLiveAt);
    } catch { setError("Failed to load slideshow"); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  const update = useCallback((patch: Partial<Slideshow>) => {
    setSs(prev => prev ? { ...prev, ...patch } : prev);
  }, []);

  const updateSlide = useCallback((i: number, patch: Partial<Slide>) => {
    setSs(prev => {
      if (!prev) return prev;
      const slides = [...prev.slides];
      slides[i] = { ...slides[i], ...patch };
      return { ...prev, slides };
    });
  }, []);

  const addSlide = useCallback(() => {
    setSs(prev => {
      if (!prev) return prev;
      const order = (prev.slides.at(-1)?.order ?? 0) + 1;
      return { ...prev, slides: [...prev.slides, { order, fit: "cover", position: "center", adjustments: { brightness: 100, contrast: 100, saturation: 100, blur: 0 } }] };
    });
  }, []);

  const removeSlide = useCallback((i: number) => {
    setSs(prev => {
      if (!prev) return prev;
      const slides = prev.slides.filter((_, idx) => idx !== i).map((sl, idx) => ({ ...sl, order: idx + 1 }));
      return { ...prev, slides };
    });
  }, []);

  const handleDragEnd = useCallback(() => {
    if (dragItem.current === null || dragOver.current === null) return;
    setSs(prev => {
      if (!prev) return prev;
      const slides = [...prev.slides];
      const [moved] = slides.splice(dragItem.current!, 1);
      slides.splice(dragOver.current!, 0, moved);
      return { ...prev, slides: slides.map((sl, i) => ({ ...sl, order: i + 1 })) };
    });
    dragItem.current = null;
    dragOver.current = null;
  }, []);

  const handleFileUpload = useCallback(async (files: File[], slideIndex?: number) => {
    if (!ss) return;
    const targetIdx = slideIndex ?? ss.slides.length;

    for (const file of files) {
      const localUrl = URL.createObjectURL(file);

      // Add slide immediately with local preview
      setSs(prev => {
        if (!prev) return prev;
        const newSlide: Slide = {
          order: (prev.slides.at(-1)?.order ?? 0) + 1,
          fit: "cover", position: "center",
          alt: file.name.replace(/\.[^.]+$/, ""),
          _localUrl: localUrl,
          adjustments: { brightness: 100, contrast: 100, saturation: 100, blur: 0 },
        };
        return { ...prev, slides: [...prev.slides, newSlide] };
      });

      // Upload to Shopify Files API
      setUploadingIdx(targetIdx);
      try {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch(`/api/slideshows/${ss.id}/upload`, { method: "POST", body: form });
        const data = await res.json();

        setSs(prev => {
          if (!prev) return prev;
          const slides = prev.slides.map(sl =>
            sl._localUrl === localUrl ? { ...sl, imageUrl: data.url, shopifyFileId: data.shopifyFileId, _localUrl: undefined } : sl
          );
          return { ...prev, slides };
        });
        URL.revokeObjectURL(localUrl);
      } catch {
        setError("Failed to upload image");
      } finally {
        setUploadingIdx(null);
      }
    }
  }, [ss]);

  const save = useCallback(async () => {
    if (!ss) return;
    setSaving(true);
    try {
      await fetch(`/api/slideshows/${ss.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: ss.name, layout: ss.layout, status: ss.status,
          tag: ss.tag, accent: ss.accent, font: ss.font,
          settings: ss.settings,
          goLiveAt: scheduleEnabled ? ss.goLiveAt : null,
          expireAt: scheduleEnabled ? ss.expireAt : null,
          slides: ss.slides.map(sl => ({
            id: sl.id, order: sl.order, imageUrl: sl.imageUrl,
            link: sl.link, linkTarget: sl.linkTarget, alt: sl.alt,
            caption: sl.caption, fit: sl.fit, position: sl.position,
            adjustments: sl.adjustments,
          })),
        }),
      });
      setToast("Saved!");
    } catch { setError("Failed to save"); }
    finally { setSaving(false); }
  }, [ss, scheduleEnabled]);

  const toggleStatus = useCallback(async () => {
    if (!ss) return;
    const next = ss.status === "LIVE" ? "DRAFT" : "LIVE";
    update({ status: next });
    await fetch(`/api/slideshows/${ss.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    setToast(`Status: ${next.toLowerCase()}`);
  }, [ss, update]);

  if (loading) return (
    <Page><Layout><Layout.Section><Card><Box padding="800" as="div"><InlineStack align="center"><Spinner /></InlineStack></Box></Card></Layout.Section></Layout></Page>
  );

  if (!ss) return (
    <Page><Banner tone="critical">{error || "Slideshow not found"}</Banner></Page>
  );

  const editSlide = editSlideIdx !== null ? ss.slides[editSlideIdx] : null;
  const settings = (ss.settings ?? {}) as Record<string, unknown>;

  return (
    <Frame>
      <Page
        backAction={{ content: "Dashboard", url: "/app" }}
        title={ss.name}
        titleMetadata={
          <Badge tone={ss.status === "LIVE" ? "success" : "attention"}>
            {ss.status.charAt(0) + ss.status.slice(1).toLowerCase()}
          </Badge>
        }
        subtitle={`ID: ${ss.id} · ${LAYOUTS.find(l => l.value === ss.layout)?.label}`}
        primaryAction={{ content: "Save", icon: SaveIcon, onAction: save, loading: saving }}
        secondaryActions={[
          { content: ss.status === "LIVE" ? "Set Draft" : "Set Live", onAction: toggleStatus },
          { content: "Embed Code", url: `/app/embed?id=${ss.id}` },
        ]}
      >
        {error && <Banner tone="critical" onDismiss={() => setError("")}>{error}</Banner>}

        <Layout>
          {/* LEFT: Slides + Preview */}
          <Layout.Section>

            {/* Layout picker */}
            <Card>
              <BlockStack gap="300">
                <Text as="h2" variant="headingSm">Layout Template</Text>
                <InlineGrid columns={3} gap="200">
                  {LAYOUTS.map(l => (
                    <div
                      key={l.value}
                      onClick={() => update({ layout: l.value })}
                      style={{
                        padding: "12px", border: `2px solid ${ss.layout === l.value ? "#6f5ef0" : "#e1e3e5"}`,
                        borderRadius: 8, cursor: "pointer", textAlign: "center",
                        background: ss.layout === l.value ? "#f5f3ff" : "white",
                        transition: "all .15s",
                      }}
                    >
                      <Text as="p" variant="bodySm" fontWeight={ss.layout === l.value ? "semibold" : "regular"}>
                        {l.label}
                      </Text>
                    </div>
                  ))}
                </InlineGrid>
              </BlockStack>
            </Card>

            {/* Slides */}
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between" blockAlign="center">
                  <Text as="h2" variant="headingSm">Slides ({ss.slides.length})</Text>
                  <ButtonGroup>
                    <Button onClick={() => setUploadModalOpen(true)} icon={ImageIcon}>Upload Images</Button>
                    <Button onClick={addSlide} icon={ImageIcon} variant="plain">Add URL</Button>
                  </ButtonGroup>
                </InlineStack>

                {ss.slides.length === 0 ? (
                  <DropZone onDrop={(_, accepted) => handleFileUpload(accepted)} accept="image/*">
                    <DropZone.FileUpload actionTitle="Upload images" actionHint="or drag and drop" />
                  </DropZone>
                ) : (
                  <BlockStack gap="200">
                    {ss.slides.map((sl, i) => (
                      <div
                        key={sl.id ?? i}
                        draggable
                        onDragStart={() => { dragItem.current = i; }}
                        onDragEnter={() => { dragOver.current = i; }}
                        onDragEnd={handleDragEnd}
                        style={{
                          display: "flex", alignItems: "center", gap: 12,
                          padding: "10px 12px", border: "1px solid #e1e3e5",
                          borderRadius: 8, background: "white", cursor: "grab",
                        }}
                      >
                        <span style={{ color: "#8c9196", cursor: "grab", fontSize: 16 }}>⠿</span>
                        <div style={{ width: 56, height: 56, borderRadius: 6, overflow: "hidden", flexShrink: 0, background: "#f0f0f4", display: "flex", alignItems: "center", justifyContent: "center" }}>
                          {(sl.imageUrl || sl._localUrl)
                            ? <img src={sl._localUrl ?? sl.imageUrl!} alt={sl.alt ?? ""} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                            : <span style={{ fontSize: 22 }}>🖼</span>
                          }
                          {uploadingIdx === i && (
                            <div style={{ position: "absolute", inset: 0, background: "rgba(255,255,255,.7)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                              <Spinner size="small" />
                            </div>
                          )}
                        </div>
                        <BlockStack gap="050" inlineSize="fill">
                          <Text as="p" variant="bodySm" fontWeight="semibold">Slide {i + 1}</Text>
                          <Text as="p" variant="bodySm" tone="subdued">{sl.alt || sl.imageUrl || "No image"}</Text>
                        </BlockStack>
                        <ButtonGroup>
                          <Button size="slim" onClick={() => setEditSlideIdx(i)}>Edit</Button>
                          <Button size="slim" tone="critical" icon={DeleteIcon} onClick={() => removeSlide(i)} />
                        </ButtonGroup>
                      </div>
                    ))}
                    <Button onClick={() => setUploadModalOpen(true)} fullWidth>+ Add More Slides</Button>
                  </BlockStack>
                )}
              </BlockStack>
            </Card>
          </Layout.Section>

          {/* RIGHT: Settings */}
          <Layout.Section variant="oneThird">

            {/* Brand Kit */}
            <Card>
              <BlockStack gap="400">
                <Text as="h2" variant="headingSm">Brand Kit</Text>
                <BlockStack gap="200">
                  <Text as="p" variant="bodySm" tone="subdued">Accent Color</Text>
                  <InlineStack gap="200" wrap>
                    {ACCENT_COLORS.map(c => (
                      <div
                        key={c}
                        onClick={() => update({ accent: c })}
                        style={{
                          width: 28, height: 28, borderRadius: "50%", background: c, cursor: "pointer",
                          border: `3px solid ${ss.accent === c ? "#fff" : "transparent"}`,
                          outline: ss.accent === c ? `2px solid ${c}` : "none",
                          boxShadow: "0 1px 3px rgba(0,0,0,.2)",
                        }}
                      />
                    ))}
                    <input type="color" value={ss.accent} onChange={e => update({ accent: e.target.value })}
                      style={{ width: 28, height: 28, borderRadius: "50%", border: "none", cursor: "pointer", padding: 0 }} />
                  </InlineStack>
                </BlockStack>
                <Select
                  label="Font"
                  value={ss.font}
                  onChange={v => update({ font: v })}
                  options={["Syne","DM Sans","Playfair Display","Georgia","Monospace"].map(f => ({ value: f, label: f }))}
                />
              </BlockStack>
            </Card>

            {/* Settings */}
            <Card>
              <BlockStack gap="400">
                <Text as="h2" variant="headingSm">Slideshow Settings</Text>
                <TextField label="Name" value={ss.name} onChange={v => update({ name: v })} autoComplete="off" />
                <Select label="Transition" value={String(settings.transition ?? "fade")}
                  onChange={v => update({ settings: { ...settings, transition: v } })} options={TRANSITIONS} />
                <TextField label="Speed (ms)" type="number" value={String(settings.speed ?? 3500)}
                  onChange={v => update({ settings: { ...settings, speed: parseInt(v) } })} autoComplete="off" />
                <Select label="Aspect Ratio" value={String(settings.aspectRatio ?? "16/9")}
                  onChange={v => update({ settings: { ...settings, aspectRatio: v } })}
                  options={["auto","16/9","4/3","1/1","21/9","9/16"].map(v => ({ value: v, label: v }))} />
                <TextField label="Tag / Category" value={ss.tag ?? ""} onChange={v => update({ tag: v })} autoComplete="off" />
                <Divider />
                {[
                  ["autoplay", "Autoplay"],
                  ["showArrows", "Show Arrows"],
                  ["showDots", "Show Navigation Dots"],
                  ["touchSwipe", "Touch / Swipe"],
                  ["pauseOnHover", "Pause on Hover"],
                  ["loop", "Loop Slides"],
                ].map(([key, label]) => (
                  <Checkbox key={key} label={label}
                    checked={settings[key] !== false}
                    onChange={v => update({ settings: { ...settings, [key]: v } })} />
                ))}
              </BlockStack>
            </Card>

            {/* Scheduling */}
            <Card>
              <BlockStack gap="400">
                <InlineStack align="space-between" blockAlign="center">
                  <Text as="h2" variant="headingSm">Scheduling</Text>
                  <Badge tone="info">Pro</Badge>
                </InlineStack>
                <Checkbox label="Scheduled Publish" checked={scheduleEnabled} onChange={setScheduleEnabled} />
                {scheduleEnabled && (
                  <BlockStack gap="300">
                    <TextField label="Go Live On" type="datetime-local" value={ss.goLiveAt?.slice(0,16) ?? ""}
                      onChange={v => update({ goLiveAt: v })} autoComplete="off" />
                    <TextField label="Expire / Go Offline" type="datetime-local" value={ss.expireAt?.slice(0,16) ?? ""}
                      onChange={v => update({ expireAt: v })} autoComplete="off" />
                    <Text as="p" variant="bodySm" tone="subdued">
                      Shopify webhooks trigger the status change automatically.
                    </Text>
                  </BlockStack>
                )}
              </BlockStack>
            </Card>
          </Layout.Section>
        </Layout>
      </Page>

      {/* Upload Modal */}
      <Modal open={uploadModalOpen} onClose={() => setUploadModalOpen(false)} title="Upload Images">
        <Modal.Section>
          <DropZone onDrop={(_, accepted) => { handleFileUpload(accepted); setUploadModalOpen(false); }} accept="image/*" allowMultiple>
            <DropZone.FileUpload actionTitle="Upload images" actionHint="Supports JPG, PNG, WebP, GIF" />
          </DropZone>
        </Modal.Section>
      </Modal>

      {/* Edit Slide Modal */}
      <Modal
        open={editSlideIdx !== null}
        onClose={() => setEditSlideIdx(null)}
        title={`Edit Slide ${editSlideIdx !== null ? editSlideIdx + 1 : ""}`}
        primaryAction={{ content: "Done", onAction: () => setEditSlideIdx(null) }}
      >
        {editSlide && editSlideIdx !== null && (
          <Modal.Section>
            <BlockStack gap="400">
              {(editSlide.imageUrl || editSlide._localUrl) && (
                <div style={{ width: "100%", height: 160, borderRadius: 8, overflow: "hidden", background: "#f0f0f4" }}>
                  <img src={editSlide._localUrl ?? editSlide.imageUrl!} alt=""
                    style={{ width: "100%", height: "100%", objectFit: editSlide.fit as "cover" ?? "cover",
                      filter: editSlide.adjustments
                        ? `brightness(${editSlide.adjustments.brightness}%) contrast(${editSlide.adjustments.contrast}%) saturate(${editSlide.adjustments.saturation}%) blur(${editSlide.adjustments.blur}px)`
                        : "none" }} />
                </div>
              )}
              <Button onClick={() => document.getElementById("swap-file")?.click()} icon={ImageIcon}>Swap Image</Button>
              <input id="swap-file" type="file" accept="image/*" style={{ display: "none" }}
                onChange={async e => {
                  const file = e.target.files?.[0]; if (!file) return;
                  const localUrl = URL.createObjectURL(file);
                  updateSlide(editSlideIdx, { _localUrl: localUrl });
                  const form = new FormData(); form.append("file", file);
                  const res = await fetch(`/api/slideshows/${ss!.id}/upload`, { method: "POST", body: form });
                  const data = await res.json();
                  updateSlide(editSlideIdx, { imageUrl: data.url, _localUrl: undefined });
                  URL.revokeObjectURL(localUrl);
                }} />
              <TextField label="Image URL" value={editSlide.imageUrl ?? ""} onChange={v => updateSlide(editSlideIdx, { imageUrl: v })} autoComplete="off" />
              <TextField label="Click Link" value={editSlide.link ?? ""} onChange={v => updateSlide(editSlideIdx, { link: v })} autoComplete="off" />
              <TextField label="Alt Text" value={editSlide.alt ?? ""} onChange={v => updateSlide(editSlideIdx, { alt: v })} autoComplete="off" />
              <TextField label="Caption" value={editSlide.caption ?? ""} onChange={v => updateSlide(editSlideIdx, { caption: v })} autoComplete="off" />
              <Divider />
              <Text as="h3" variant="headingSm">Image Adjustments</Text>
              {(["brightness","contrast","saturation"] as const).map(key => (
                <RangeSlider key={key} label={`${key.charAt(0).toUpperCase()}${key.slice(1)}: ${editSlide.adjustments?.[key] ?? 100}%`}
                  min={0} max={200} value={editSlide.adjustments?.[key] ?? 100}
                  onChange={v => updateSlide(editSlideIdx, { adjustments: { ...(editSlide.adjustments ?? { brightness:100,contrast:100,saturation:100,blur:0 }), [key]: v as number } })} />
              ))}
              <RangeSlider label={`Blur: ${editSlide.adjustments?.blur ?? 0}px`} min={0} max={10} step={0.5}
                value={editSlide.adjustments?.blur ?? 0}
                onChange={v => updateSlide(editSlideIdx, { adjustments: { ...(editSlide.adjustments ?? { brightness:100,contrast:100,saturation:100,blur:0 }), blur: v as number } })} />
            </BlockStack>
          </Modal.Section>
        )}
      </Modal>

      {toast && <Toast content={toast} onDismiss={() => setToast(null)} />}
    </Frame>
  );
}
