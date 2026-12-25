"use client";

import { Component, type ReactNode } from "react";

/** Keeps one file that fails to load from taking the whole gallery down. */
export default class Fallback extends Component<{ children: ReactNode; onError?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn("left out of the gallery:", error);
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
