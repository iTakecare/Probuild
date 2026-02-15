import { create } from "zustand";

interface ModalState {
  isOpen: boolean;
  component: string | null;
  props: Record<string, unknown>;
}

interface UIState {
  sidebarExpanded: boolean;
  toggleSidebar: () => void;
  setSidebarExpanded: (expanded: boolean) => void;

  modal: ModalState;
  openModal: (component: string, props?: Record<string, unknown>) => void;
  closeModal: () => void;

  confirmDialog: {
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: (() => void) | null;
    variant: "danger" | "warning" | "info";
  };
  openConfirmDialog: (config: {
    title: string;
    message: string;
    onConfirm: () => void;
    variant?: "danger" | "warning" | "info";
  }) => void;
  closeConfirmDialog: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  sidebarExpanded: true,
  toggleSidebar: () => set((state) => ({ sidebarExpanded: !state.sidebarExpanded })),
  setSidebarExpanded: (expanded) => set({ sidebarExpanded: expanded }),

  modal: { isOpen: false, component: null, props: {} },
  openModal: (component, props = {}) =>
    set({ modal: { isOpen: true, component, props } }),
  closeModal: () =>
    set({ modal: { isOpen: false, component: null, props: {} } }),

  confirmDialog: {
    isOpen: false,
    title: "",
    message: "",
    onConfirm: null,
    variant: "info",
  },
  openConfirmDialog: ({ title, message, onConfirm, variant = "info" }) =>
    set({
      confirmDialog: { isOpen: true, title, message, onConfirm, variant },
    }),
  closeConfirmDialog: () =>
    set({
      confirmDialog: {
        isOpen: false,
        title: "",
        message: "",
        onConfirm: null,
        variant: "info",
      },
    }),
}));
