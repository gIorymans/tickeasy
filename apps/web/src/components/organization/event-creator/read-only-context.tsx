"use client";

import { createContext, useContext } from "react";

/**
 * Set when the event form is shown for viewing only (an event awaiting approval): the shared editors
 * keep their layout but hide every control that adds, removes, uploads or formats.
 */
const ReadOnlyContext = createContext(false);

export const EditorReadOnlyProvider = ReadOnlyContext.Provider;

export function useEditorReadOnly() { return useContext(ReadOnlyContext); }
