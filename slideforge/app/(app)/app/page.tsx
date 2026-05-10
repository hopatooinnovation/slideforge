// app/(app)/app/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Page, Layout, Card, ResourceList, ResourceItem, Text, Badge,
  Button, ButtonGroup, EmptyState, InlineStack, BlockStack,
  Thumbnail, Banner, SkeletonBodyText, Modal, TextField,
  Select, InlineGrid, Box, Divider,
} from "@shopify/polaris";
import { PlusIcon, ImportIcon, ExportIcon } from "@shopify/polaris-icons";

type Slideshow = {
  id: string; name: string; layout: string; status: string;
  tag?: string; slides: { id: string; imageUrl?: string; alt?: string }[];
  updatedAt: string;
};

const LAYOUT_LABELS: Record<string, string> = {
  MARQUEE: "Marquee Scroll", FULLSCREEN: "Fullscreen Hero",
  FILMSTRIP: "Film Strip", MOSAIC: "Mosaic Grid",
  CAROUSEL: "Card Carousel", LOGOBAND: "Logo Band",
};

export default function DashboardPage() {
  const [shows, setShows] = useState<Slideshow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newLayout, setNewLayout] = useState("FULLSCREEN");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/slideshows");
      const data = await res.json();
      setShows(data.slideshows ?? []);
    } catch { setError("Failed to load slideshows"); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  const handleCreate = useCallback(async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/slideshows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), layout: newLayout }),
      });
      const data = await res.json();
      setNewModalOpen(false);
      setNewName("");
      window.location.href = `/app/editor/${data.slideshow.id}`;
    } catch { setError("Failed to create slideshow"); }
    finally { setCreating(false); }
  }, [newName, newLayout]);

  const handleDelete = useCallback(async (id: string) => {
    if (!confirm("Delete this slideshow? This cannot be undone.")) return;
    await fetch(`/api/slideshows/${id}`, { method: "DELETE" });
    load();
  }, []);

  const handleToggleStatus = useCallback(async (ss: Slideshow) => {
    const next = ss.status === "LIVE" ? "DRAFT" : "LIVE";
    await fetch(`/api/slideshows/${ss.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: next }),
    });
    load();
  }, []);

  const live = shows.filter(s => s.status === "LIVE").length;
  const totalSlides = shows.reduce((a, s) => a + s.slides.length, 0);

  return (
    <Page
      title="SlideForge Pro"
      subtitle="Shopify Slideshow Manager"
      primaryAction={{
        content: "New Slideshow",
        icon: PlusIcon,
        onAction: () => setNewModalOpen(true),
      }}
      secondaryActions={[
        { content: "Import", icon: ImportIcon, url: "/app/import" },
        { content: "Export", icon: ExportIcon, url: "/app/export" },
      ]}
    >
      <Layout>
        {error && (
          <Layout.Section>
            <Banner tone="critical" onDismiss={() => setError("")}>{error}</Banner>
          </Layout.Section>
        )}

        {/* Stats row */}
        <Layout.Section>
          <InlineGrid columns={4} gap="400">
            {[
              { label: "Total Slideshows", value: shows.length, tone: "base" },
              { label: "Live", value: live, tone: "success" },
              { label: "Total Slides", value: totalSlides, tone: "base" },
              { label: "Layouts Used", value: new Set(shows.map(s => s.layout)).size, tone: "base" },
            ].map(({ label, value }) => (
              <Card key={label}>
                <BlockStack gap="100">
                  <Text as="p" variant="bodySm" tone="subdued">{label}</Text>
                  <Text as="p" variant="headingXl" fontWeight="bold">{loading ? "—" : value}</Text>
                </BlockStack>
              </Card>
            ))}
          </InlineGrid>
        </Layout.Section>

        {/* Slideshow list */}
        <Layout.Section>
          <Card padding="0">
            {loading ? (
              <Box padding="400"><SkeletonBodyText lines={6} /></Box>
            ) : shows.length === 0 ? (
              <EmptyState
                heading="No slideshows yet"
                image="https://cdn.shopify.com/s/files/1/0262/4071/2726/files/emptystate-files.png"
                action={{ content: "Create your first slideshow", onAction: () => setNewModalOpen(true) }}
              >
                <p>Create beautiful image slideshows for your Shopify store.</p>
              </EmptyState>
            ) : (
              <ResourceList
                resourceName={{ singular: "slideshow", plural: "slideshows" }}
                items={shows}
                renderItem={(ss) => {
                  const thumb = ss.slides.find(sl => sl.imageUrl);
                  return (
                    <ResourceItem
                      id={ss.id}
                      url={`/app/editor/${ss.id}`}
                      media={
                        thumb?.imageUrl
                          ? <Thumbnail source={thumb.imageUrl} alt={thumb.alt ?? ss.name} size="medium" />
                          : <div style={{ width: 60, height: 60, background: "#f0f0f4", borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24 }}>🖼</div>
                      }
                      accessibilityLabel={`Edit ${ss.name}`}
                      shortcutActions={[
                        { content: ss.status === "LIVE" ? "Set Draft" : "Set Live", onAction: () => handleToggleStatus(ss) },
                        { content: "Delete", destructive: true, onAction: () => handleDelete(ss.id) },
                      ]}
                    >
                      <InlineStack align="space-between" blockAlign="center">
                        <BlockStack gap="100">
                          <Text as="h3" variant="bodyMd" fontWeight="semibold">{ss.name}</Text>
                          <InlineStack gap="200" blockAlign="center">
                            <Badge tone={ss.status === "LIVE" ? "success" : "attention"}>
                              {ss.status.charAt(0) + ss.status.slice(1).toLowerCase()}
                            </Badge>
                            <Badge>{LAYOUT_LABELS[ss.layout] ?? ss.layout}</Badge>
                            <Text as="span" variant="bodySm" tone="subdued">{ss.slides.length} slides</Text>
                          </InlineStack>
                        </BlockStack>
                        <Text as="span" variant="bodySm" tone="subdued">
                          Updated {new Date(ss.updatedAt).toLocaleDateString()}
                        </Text>
                      </InlineStack>
                    </ResourceItem>
                  );
                }}
              />
            )}
          </Card>
        </Layout.Section>
      </Layout>

      {/* New Slideshow Modal */}
      <Modal
        open={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        title="Create New Slideshow"
        primaryAction={{ content: "Create & Edit", onAction: handleCreate, loading: creating }}
        secondaryActions={[{ content: "Cancel", onAction: () => setNewModalOpen(false) }]}
      >
        <Modal.Section>
          <BlockStack gap="400">
            <TextField
              label="Slideshow Name"
              value={newName}
              onChange={setNewName}
              placeholder="e.g. Hero Banners, Vendor Logos…"
              autoComplete="off"
            />
            <Select
              label="Layout Template"
              value={newLayout}
              onChange={setNewLayout}
              options={Object.entries(LAYOUT_LABELS).map(([value, label]) => ({ value, label }))}
              helpText="You can change this later in the editor"
            />
          </BlockStack>
        </Modal.Section>
      </Modal>
    </Page>
  );
}
