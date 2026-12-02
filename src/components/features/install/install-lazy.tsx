"use client";

import dynamic from "next/dynamic";

/** The install card/banner, downloaded after the screen has opened. */
export const InstallAppLazy = dynamic(() => import("./install-app").then((m) => m.InstallApp), { ssr: false });
