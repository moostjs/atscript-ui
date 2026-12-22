import { ref, watch, onBeforeUnmount, type Ref } from "vue";

export function useAsDropdown(containerRef: Ref<HTMLElement | null>) {
  const isOpen = ref(false);

  function toggle() {
    isOpen.value = !isOpen.value;
  }

  function close() {
    isOpen.value = false;
  }

  function select(callback: () => void) {
    callback();
    close();
  }

  function onClickOutside(event: MouseEvent) {
    if (containerRef.value && !containerRef.value.contains(event.target as Node)) {
      close();
    }
  }

  // Escape closes the menu alone — not the dialog around it — and hands focus to its trigger.
  function onKeydown(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    event.preventDefault();
    close();
    containerRef.value?.querySelector("button")?.focus();
  }

  // Lazy listeners: only active while the dropdown is open
  watch(isOpen, (open) => {
    if (open) {
      document.addEventListener("click", onClickOutside, true);
      document.addEventListener("keydown", onKeydown, true);
    } else {
      stopListening();
    }
  });

  function stopListening() {
    document.removeEventListener("click", onClickOutside, true);
    document.removeEventListener("keydown", onKeydown, true);
  }

  onBeforeUnmount(stopListening);

  return { isOpen, toggle, close, select };
}
