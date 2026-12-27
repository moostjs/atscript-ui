<script setup lang="ts">
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from "reka-ui";
import { computed, nextTick, onScopeDispose, ref, watch, type ComponentPublicInstance } from "vue";
import { ASPECT_LABELS } from "@atscript/ui-table";
import { createPresetManager, type PresetManagerRow } from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useTableContext } from "../../composables/use-table-state";
import { ASPECT_ICONS } from "../../composables/preset-aspect-icons";
import { useSeedOnOpen } from "../../composables/use-seed-on-open";

/**
 * Tier-2 default — preset management dialog. Pending-changes model: pin /
 * star / public toggles batch in memory and apply in one round-trip on
 * Save. Rename / delete commit immediately (rename is intentional text
 * editing; delete is already gated by `state.prompt()`).
 */
const { state } = useTableContext();
const { t } = useAsTexts();

const isOpen = computed({
  get: () => state.preset.dialogOpen.value,
  set: (val: boolean) => {
    state.preset.dialogOpen.value = val;
  },
});

const manager = createPresetManager(state, { t });
onScopeDispose(manager.start());
const {
  search: searchQuery,
  sections,
  matchCount,
  counterText,
  showsOwners,
  showsPublic,
  isDirty,
  saving,
  errorText,
  favoriteIds: pendingFavIds,
  defaultId: pendingDefaultId,
  activeId: pendingActiveId,
  deletedIds: pendingDeleteIds,
  editingId,
  editingValue,
  startRename,
  stageRename,
  endRename,
  save,
  discard,
} = manager;

const searchInputRef = ref<HTMLInputElement | null>(null);
// Wait one tick so Reka's DialogContent focus-trap settles before
// we steal focus to the search input.
useSeedOnOpen(isOpen, () => void nextTick(() => searchInputRef.value?.focus()));

// A plain handle on the active input avoids the v-for
// template-ref-coerces-to-array issue.
let renameInputRef: HTMLInputElement | null = null;

function setRenameInputRef(el: Element | ComponentPublicInstance | null) {
  // The function ref sits on the native rename `<input>`.
  if (el) renameInputRef = el as HTMLInputElement;
}

// Reka's DialogContent races our nextTick by focusing the dialog itself
// on mousedown via its focus-scope. Two RAF ticks (Vue mount + Reka
// settle) lets our focus+select stick on the first click.
watch(
  editingId,
  (id) => {
    if (!id) {
      renameInputRef = null;
      return;
    }
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        renameInputRef?.focus();
        renameInputRef?.select();
      });
    });
  },
  { flush: "post" },
);

function rowFavTitle(row: PresetManagerRow): string {
  if (row.kind !== "public") return "";
  return t(pendingFavIds.value.has(row.id) ? "UI_PRESET_FAVORITED" : "UI_PRESET_CLICK_TO_FAVORITE");
}

function rowDefaultTitle(row: PresetManagerRow): string {
  return t(row.id === pendingDefaultId.value ? "UI_PRESET_DEFAULT" : "UI_PRESET_CLICK_TO_PIN");
}

function rowPublicTitle(row: PresetManagerRow): string {
  if (row.kind === "system") return "";
  if (row.kind === "owned") {
    return t(row.isPublic ? "UI_PRESET_PUBLIC" : "UI_PRESET_PRIVATE");
  }
  return t("UI_PRESET_SHARED_PUBLIC");
}
</script>

<template>
  <DialogRoot v-model:open="isOpen">
    <DialogPortal>
      <DialogOverlay class="as-preset-dialog-overlay" />
      <DialogContent
        class="as-preset-dialog-content"
        @escape-key-down="
          (ev: Event) => {
            ev.preventDefault();
            discard();
          }
        "
        @pointer-down-outside="
          (ev: Event) => {
            ev.preventDefault();
            discard();
          }
        "
      >
        <header class="as-preset-dialog-header">
          <DialogTitle class="as-preset-dialog-title">{{
            t("UI_PRESET_DIALOG_TITLE")
          }}</DialogTitle>
          <DialogDescription class="as-sr-only">
            {{
              t(showsPublic ? "UI_PRESET_DIALOG_DESCRIPTION" : "UI_PRESET_DIALOG_DESCRIPTION_OWN")
            }}
          </DialogDescription>
          <span class="as-preset-dialog-counter">{{ counterText }}</span>
          <DialogClose
            class="as-preset-dialog-close"
            :aria-label="t('UI_CLOSE')"
            @click.prevent="discard"
          >
            <span class="i-as-close" aria-hidden="true" />
          </DialogClose>
        </header>

        <div class="as-preset-dialog-toolbar">
          <div class="as-preset-dialog-search">
            <span class="i-as-search as-preset-dialog-search-icon" aria-hidden="true" />
            <input
              ref="searchInputRef"
              v-model="searchQuery"
              type="search"
              class="as-preset-dialog-search-input"
              :placeholder="t(showsOwners ? 'UI_PRESET_SEARCH' : 'UI_PRESET_SEARCH_OWN')"
            />
          </div>
          <div class="as-preset-dialog-legend">
            <span class="as-preset-dialog-legend-item">
              <span class="i-as-pin as-preset-dialog-legend-icon" aria-hidden="true" />
              <span>{{ t("UI_PRESET_LEGEND_DEFAULT") }}</span>
            </span>
            <span v-if="showsOwners" class="as-preset-dialog-legend-item">
              <span class="i-as-star as-preset-dialog-legend-icon" aria-hidden="true" />
              <span>{{ t("UI_PRESET_LEGEND_FAVORITE") }}</span>
            </span>
            <span v-if="showsPublic" class="as-preset-dialog-legend-item">
              <span class="i-as-eye-off as-preset-dialog-legend-icon" aria-hidden="true" />
              <span>{{ t("UI_PRESET_LEGEND_PUBLIC") }}</span>
            </span>
            <span class="as-preset-dialog-legend-item">
              <span class="i-as-trash as-preset-dialog-legend-icon" aria-hidden="true" />
              <span>{{ t("UI_PRESET_LEGEND_DELETE") }}</span>
            </span>
          </div>
        </div>

        <div class="as-preset-dialog-body">
          <p v-if="matchCount === 0" class="as-preset-dialog-empty">
            {{ t("UI_PRESET_NO_MATCH", { query: searchQuery }) }}
          </p>
          <template v-for="section in sections" v-else :key="section.kind">
            <div class="as-preset-dialog-section-header">{{ section.label }}</div>
            <div
              v-for="row in section.rows"
              :key="row.id"
              class="as-preset-dialog-row"
              :data-deleted="pendingDeleteIds.has(row.id) ? '' : undefined"
            >
              <!-- First column: pick which preset becomes active on Save.
                 Radio (single-select — exactly one preset is applied at
                 a time). Clicking it sets `pendingActiveId`; the actual
                 `applyPreset` runs in the Save batch. -->
              <input
                type="radio"
                name="as-preset-dialog-active"
                class="as-preset-dialog-row-active"
                :value="row.id"
                :checked="row.id === pendingActiveId"
                @change="pendingActiveId = row.id"
                :title="
                  t(
                    row.id === pendingActiveId
                      ? 'UI_PRESET_WILL_APPLY'
                      : 'UI_PRESET_CLICK_TO_APPLY',
                  )
                "
              />
              <button
                type="button"
                class="as-preset-dialog-row-default"
                :data-on="row.id === pendingDefaultId ? '' : undefined"
                :aria-pressed="row.id === pendingDefaultId"
                :title="rowDefaultTitle(row)"
                @click="manager.toggleDefault(row.id)"
              >
                <span
                  :class="row.id === pendingDefaultId ? 'i-as-pin-filled' : 'i-as-pin'"
                  aria-hidden="true"
                />
              </button>
              <!-- Star: only meaningful for non-owned, non-system rows. Own
                 + system rows already render in the picker so the star
                 would be a no-op. Keep a sized spacer so the column-grid
                 stays aligned, where there are presets of others at all. -->
              <button
                v-if="row.kind === 'public'"
                type="button"
                class="as-preset-dialog-row-fav"
                :data-on="pendingFavIds.has(row.id) ? '' : undefined"
                :aria-pressed="pendingFavIds.has(row.id)"
                :title="rowFavTitle(row)"
                @click="manager.toggleFavorite(row.id)"
              >
                <span
                  :class="pendingFavIds.has(row.id) ? 'i-as-star-filled' : 'i-as-star'"
                  aria-hidden="true"
                />
              </button>
              <span
                v-else-if="showsOwners"
                class="as-preset-dialog-row-fav-spacer"
                aria-hidden="true"
              />
              <div class="as-preset-dialog-row-label">
                <input
                  v-if="editingId === row.id"
                  :ref="setRenameInputRef"
                  v-model="editingValue"
                  class="as-preset-dialog-row-rename"
                  type="text"
                  @input="stageRename"
                  @keydown.enter.prevent="endRename"
                  @keydown.escape.prevent="endRename"
                  @blur="endRename"
                />
                <span
                  v-else-if="row.kind === 'owned' && !pendingDeleteIds.has(row.id)"
                  class="as-preset-dialog-row-label-text as-preset-dialog-row-label-text-editable"
                  :data-pending="row.pendingLabel ? '' : undefined"
                  :title="
                    t(row.pendingLabel ? 'UI_PRESET_RENAME_PENDING' : 'UI_PRESET_CLICK_TO_RENAME')
                  "
                  @mousedown.prevent.stop="startRename(row)"
                >
                  {{ row.label }}
                </span>
                <span
                  v-else
                  class="as-preset-dialog-row-label-text"
                  :data-pending="row.pendingLabel ? '' : undefined"
                  >{{ row.label }}</span
                >
              </div>
              <span v-if="showsOwners" class="as-preset-dialog-row-owner">
                <span v-if="row.kind === 'owned'" class="as-preset-dialog-row-owner-self">{{
                  t("UI_PRESET_OWNER_YOU")
                }}</span>
                <template v-else>{{ row.ownerLabel }}</template>
              </span>
              <div class="as-preset-dialog-aspect-strip">
                <span
                  v-for="a in state.preset.availableAspects"
                  :key="a"
                  class="as-preset-dialog-aspect-chip"
                  :data-on="row.aspects.includes(a) ? '' : undefined"
                  :title="t(ASPECT_LABELS[a])"
                >
                  <span :class="ASPECT_ICONS[a]" aria-hidden="true" />
                </span>
              </div>
              <button
                v-if="manager.canTogglePublic(row)"
                type="button"
                class="as-preset-dialog-row-public-toggle"
                :data-on="row.isPublic ? '' : undefined"
                :aria-pressed="row.isPublic"
                :title="rowPublicTitle(row)"
                @click="manager.togglePublic(row.id)"
              >
                <span :class="row.isPublic ? 'i-as-eye' : 'i-as-eye-off'" aria-hidden="true" />
              </button>
              <span
                v-else-if="showsPublic && row.kind === 'public'"
                class="as-preset-dialog-row-public-indicator"
                :title="rowPublicTitle(row)"
              >
                <span class="i-as-eye" aria-hidden="true" />
              </span>
              <span
                v-else-if="showsPublic"
                class="as-preset-dialog-row-public-spacer"
                aria-hidden="true"
              />
              <button
                v-if="row.kind === 'owned'"
                type="button"
                class="as-preset-dialog-row-delete"
                :data-on="pendingDeleteIds.has(row.id) ? '' : undefined"
                :aria-pressed="pendingDeleteIds.has(row.id)"
                :title="
                  t(
                    pendingDeleteIds.has(row.id)
                      ? 'UI_PRESET_MARKED_DELETE'
                      : 'UI_PRESET_MARK_DELETE',
                  )
                "
                @click="manager.toggleDeleted(row.id)"
              >
                <span class="i-as-trash" aria-hidden="true" />
              </button>
              <span v-else class="as-preset-dialog-row-delete-spacer" aria-hidden="true" />
            </div>
          </template>
        </div>

        <footer class="as-preset-dialog-footer">
          <div class="as-preset-dialog-footer-status">
            <span v-if="errorText" class="as-preset-dialog-footer-error" role="alert">{{
              errorText
            }}</span>
            <span v-else-if="isDirty" class="as-preset-dialog-footer-unsaved">
              <span class="as-preset-dialog-footer-unsaved-dot" aria-hidden="true" />
              {{ t("UI_PRESET_UNSAVED") }}
            </span>
          </div>
          <div class="as-preset-dialog-footer-actions">
            <button type="button" class="as-preset-dialog-footer-close" @click="discard">
              {{ t("UI_CANCEL") }}
            </button>
            <button
              type="button"
              class="as-preset-dialog-footer-save"
              :disabled="!isDirty || saving"
              @click="save"
            >
              {{ t(saving ? "UI_PRESET_SAVING" : "UI_SAVE") }}
            </button>
          </div>
        </footer>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
