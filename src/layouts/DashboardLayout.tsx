import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopNav } from "@/components/layout/TopNav";
import { IS_DEMO } from "@/utils/constants";

/**
 * The main authenticated shell: fixed sidebar + top nav, with an animated
 * outlet for page content. Used by every route.
 */
export function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();

  return (
    <div className="min-h-screen bg-background">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      <div className="lg:pl-64">
        <TopNav onMenuClick={() => setSidebarOpen(true)} />

        {IS_DEMO && (
          <p className="border-b border-border bg-secondary/40 px-4 py-2 text-xs text-muted-foreground lg:px-8">
            <span className="font-medium text-foreground">Public demo.</span> Test runs are real:
            sign in as Tester and start one, or create an account and check your own API under My
            APIs. The CI/CD and Docker pages, the weekly changes, the p95
            line and the first 20 runs are sample data.
          </p>
        )}

        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 lg:px-8 lg:py-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
