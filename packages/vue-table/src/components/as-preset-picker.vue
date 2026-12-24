<script setup lang="ts">
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "reka-ui";
import { h, nextTick, onScopeDispose, ref, useId, watch } from "vue";
import { type PresetAspect, ASPECT_LABELS } from "@atscript/ui-table";
import { selectOnFocus } from "@atscript/ui-core/form";
import { createPresetPicker } from "@atscript/ui-core/table";
import { useTableContext } from "../composables/use-table-state";
import { useAsTexts } from "@atscript/vue-form/locale";
import { ASPECT_ICONS } from "../composables/preset-aspect-icons";

/**
 * Tier-1 dropdown picker. Renders nothing when the presets feature is
 * disabled (`presetsAvailable = false`), so consumers can place
 * `<AsPresetPicker />` unconditionally in their toolbar.
 */
const { state } = useTableContext();
const { t } = useAsTexts();

const picker = createPresetPicker(state, { t });
onScopeDispose(picker.start());
const {
  open,
  sections,
  activeLabel,
  errorText,
  canSave,
  canPublish,
  openSaveAs,
  cancelSaveAs,
  commitSaveAs,
  applyPreset,
  saveActive,
  resetActive,
  openManager,
} = picker;
const {
  open: saveAsOpen,
  label: saveAsLabel,
  public: saveAsPublic,
  aspects: saveAsAspectsMask,
} = picker.saveAs;
const saveAsInputRef = ref<HTMLInputElement | null>(null);
const titleId = useId();

// Reka's MenuContent and the menu's own close-restore both move focus
// elsewhere (popover container / picker trigger button) right after the
// popover mounts, sometimes seconds later as the menu's animation
// settles. Run a `focusin`-driven assertion loop for the WHOLE time the
// popover is open — bound to its lifecycle, not a fixed window — so any
// stray focus steal gets corrected. Tab to a form control inside the
// popover is exempt (must not be undone).
const FORM_TAGS = new Set(["INPUT", "BUTTON", "TEXTAREA", "SELECT"]);
let focusStickListener: ((event: FocusEvent) => void) | null = null;
function disposeFocusStick() {
  if (focusStickListener !== null) {
    document.removeEventListener("focusin", focusStickListener, true);
    focusStickListener = null;
  }
}
onScopeDispose(disposeFocusStick);
watch(saveAsOpen, (open) => {
  disposeFocusStick();
  if (!open) return;
  let popover: Element | null = null;
  const stickFocus = (event?: FocusEvent) => {
    const input = saveAsInputRef.value;
    if (!input) return;
    if (event && event.target === input) return;
    if (popover === null) popover = input.closest(".as-preset-picker-popover");
    const target = (event?.target as Element | null) ?? document.activeElement;
    if (
      target instanceof HTMLElement &&
      popover?.contains(target) &&
      FORM_TAGS.has(target.tagName)
    ) {
      return;
    }
    input.focus();
    // The name it starts with is there to be replaced.
    selectOnFocus({ target: input });
  };
  focusStickListener = stickFocus;
  void nextTick(() => stickFocus());
  document.addEventListener("focusin", stickFocus, true);
});

/**
 * The one error block. The menu and the Save-as popover are mutually
 * exclusive branches, so it renders through a local function instead of
 * being duplicated in both templates.
 */
function ErrorNote() {
  if (!errorText.value) return null;
  return h("div", { class: "as-preset-picker-error", role: "alert" }, errorText.value);
}

function toggleAspect(a: PresetAspect, ev: Event) {
  picker.toggleAspect(a, (ev.target as HTMLInputElement).checked);
}
</script>

<template>
  <DropdownMenuRoot v-if="state.preset.available.value" v-model:open="open" :modal="false">
    <DropdownMenuTrigger as-child>
      <button type="button" class="as-preset-picker-trigger">
        <span class="as-preset-picker-trigger-label">{{ activeLabel }}</span>
        <span v-if="state.preset.isDirty.value" class="as-preset-picker-trigger-dirty">*</span>
        <span class="as-preset-picker-trigger-chevron i-as-chevron-down" aria-hidden="true" />
      </button>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        v-if="!saveAsOpen"
        class="as-preset-picker-menu"
        :side-offset="4"
        align="start"
      >
        <template v-for="(section, sIdx) in sections" :key="section.kind">
          <DropdownMenuSeparator
            v-if="sIdx > 0 && section.items.length > 0"
            class="as-preset-picker-separator"
          />
          <div v-if="section.items.length > 0" class="as-preset-picker-section">
            <div v-if="section.showHeader" class="as-preset-picker-section-header">
              {{ section.label }}
            </div>
            <DropdownMenuItem
              v-for="item in section.items"
              :key="`${section.kind}-${item.id}`"
              class="as-preset-picker-item"
              :data-active="item.id === state.preset.activeId.value ? '' : undefined"
              @select="applyPreset(item.id)"
            >
              <span class="as-preset-picker-item-active i-as-check" aria-hidden="true" />
              <span class="as-preset-picker-item-label">{{ item.label }}</span>
              <span v-if="item.meta" class="as-preset-picker-item-meta">{{ item.meta }}</span>
              <span class="as-preset-picker-item-aspects">
                <span
                  v-for="a in state.preset.availableAspects"
                  :key="a"
                  class="as-preset-picker-item-aspect-chip"
                  :data-on="item.aspects.includes(a) ? '' : undefined"
                  :title="t(ASPECT_LABELS[a])"
                >
                  <span :class="ASPECT_ICONS[a]" aria-hidden="true" />
                </span>
              </span>
            </DropdownMenuItem>
          </div>
        </template>

        <!-- Action row -->
        <DropdownMenuSeparator class="as-preset-picker-separator" />
        <p v-if="state.preset.droppedFields.value" class="as-preset-picker-note" role="note">
          {{ t("UI_PRESET_FIELDS_UNAVAILABLE") }}
        </p>
        <ErrorNote />
        <DropdownMenuItem
          v-if="canSave"
          class="as-preset-picker-action as-preset-picker-action-primary"
          @select="saveActive"
        >
          <span class="as-preset-picker-action-icon i-as-check" aria-hidden="true" />
          <span class="as-preset-picker-action-label">{{ t("UI_SAVE") }}</span>
          <kbd class="as-kbd">S</kbd>
        </DropdownMenuItem>
        <DropdownMenuItem
          class="as-preset-picker-action"
          @select="
            (ev: Event) => {
              ev.preventDefault();
              openSaveAs();
            }
          "
        >
          <span class="as-preset-picker-action-icon i-as-plus" aria-hidden="true" />
          <span class="as-preset-picker-action-label">{{ t("UI_PRESET_SAVE_AS") }}</span>
          <kbd class="as-kbd">A</kbd>
        </DropdownMenuItem>
        <DropdownMenuItem
          v-if="state.preset.isDirty.value"
          class="as-preset-picker-action"
          @select="resetActive"
        >
          <span class="as-preset-picker-action-icon i-as-refresh" aria-hidden="true" />
          <span class="as-preset-picker-action-label">{{ t("UI_PRESET_RESET") }}</span>
          <kbd class="as-kbd">R</kbd>
        </DropdownMenuItem>
        <DropdownMenuSeparator class="as-preset-picker-separator" />
        <DropdownMenuItem class="as-preset-picker-action" @select="openManager">
          <span class="as-preset-picker-action-icon i-as-settings" aria-hidden="true" />
          <span class="as-preset-picker-action-label">{{ t("UI_PRESET_MANAGE") }}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>

      <!-- Inline Save-as popover (replaces menu content while open). -->
      <DropdownMenuContent
        v-else
        as-child
        :side-offset="4"
        align="start"
        @escape-key-down="cancelSaveAs"
        @pointer-down-outside="cancelSaveAs"
      >
        <!-- A form: `role="menu"`, which Reka gives the content, is for entries only. -->
        <div
          class="as-preset-picker-popover"
          role="dialog"
          :aria-labelledby="titleId"
          :aria-orientation="undefined"
        >
          <!-- The popover's vertical-stack layout lives on this inner wrapper
               so the Tab keydown bubbles through a real DOM element before
               reaching Reka's RovingFocusGroup on MenuContent — without the
               intercept, RovingFocusGroup would pin focus on the first menu
               item. Escape/Enter still bubble so `@escape-key-down` fires. -->
          <div class="as-preset-picker-popover-inner" @keydown.tab.stop>
            <h3 :id="titleId" class="as-preset-picker-popover-title">
              {{ t("UI_PRESET_SAVE_AS_TITLE") }}
            </h3>
            <!-- Only the form body scrolls. The title, the error note and the
                 Cancel/Save footer stay pinned, so a short viewport (or a long
                 aspect list) can never put the buttons — or the reason a save
                 just failed — out of reach behind a scroll. -->
            <div class="as-preset-picker-popover-body">
              <div class="as-preset-picker-popover-field">
                <label class="as-preset-picker-popover-label" for="as-preset-picker-label">{{
                  t("UI_PRESET_NAME")
                }}</label>
                <input
                  id="as-preset-picker-label"
                  ref="saveAsInputRef"
                  v-model="saveAsLabel"
                  class="as-preset-picker-popover-input"
                  type="text"
                  @keydown.enter.prevent="commitSaveAs"
                />
              </div>
              <div class="as-preset-picker-popover-aspects">
                <span class="as-preset-picker-popover-label">{{
                  t("UI_PRESET_SAVE_ASPECTS")
                }}</span>
                <label
                  v-for="a in state.preset.availableAspects"
                  :key="a"
                  class="as-preset-picker-popover-aspect"
                >
                  <input
                    type="checkbox"
                    :checked="saveAsAspectsMask[a] === true"
                    @change="(ev: Event) => toggleAspect(a, ev)"
                  />
                  <span
                    :class="[ASPECT_ICONS[a], 'as-preset-picker-popover-aspect-icon']"
                    aria-hidden="true"
                  />
                  {{ t(ASPECT_LABELS[a]) }}
                </label>
              </div>
              <p
                v-if="state.residualFilters.value.length > 0"
                class="as-preset-picker-popover-note"
              >
                {{ t("UI_PRESET_RESIDUAL_NOT_SAVED") }}
              </p>
              <template v-if="canPublish">
                <div class="as-preset-picker-popover-separator" />
                <label class="as-preset-picker-popover-public">
                  <input v-model="saveAsPublic" type="checkbox" />
                  <span
                    class="i-as-eye-off as-preset-picker-popover-aspect-icon"
                    aria-hidden="true"
                  />
                  {{ t("UI_PRESET_MAKE_PUBLIC") }}
                </label>
              </template>
            </div>
            <ErrorNote />
            <div class="as-preset-picker-popover-footer">
              <button type="button" class="as-preset-picker-popover-cancel" @click="cancelSaveAs">
                {{ t("UI_CANCEL") }}
              </button>
              <button
                type="button"
                class="as-preset-picker-popover-save"
                :disabled="!saveAsLabel.trim()"
                @click="commitSaveAs"
              >
                {{ t("UI_SAVE") }}
              </button>
            </div>
          </div>
        </div>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>
