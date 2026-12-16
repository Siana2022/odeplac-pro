'use client'

import React, { useEffect, useState } from "react";
import Sidebar from "../../components/layout/Sidebar";
import ChatBox from "../../components/chat/ChatBox";
import OfflineStatus from "../../components/offline/OfflineStatus";
import { Menu, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const router = useRouter();

  // Si entra un cliente o un encargado, lo mandamos a su vista reducida.
  useEffect(() => {
    let active = true;
    const check = async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: perfil } = await supabase.from('perfiles').select('rol').eq('id', user.id).single();
      if (!active || !perfil) return;
      if (perfil.rol === 'cliente') router.replace('/portal');
      if (perfil.rol === 'encargado') router.replace('/encargado');
    };
    check();
    return () => { active = false; };
  }, [router]);

  useEffect(() => {
    // Guardar la portada autenticada en el service worker para que el icono
    // de la tablet abra la app sin cobertura.
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.ready
      .then(reg => reg.active?.postMessage({ type: 'CACHE_START_URL' }))
      .catch(() => {})
  }, []);

  return (
    <div className="flex min-h-screen bg-[#295693] overflow-x-hidden">

      {/* Sidebar con lógica de visibilidad móvil */}
      <div className={`
        fixed inset-y-0 left-0 z-[100] transform transition-transform duration-300 ease-in-out tablet:relative tablet:translate-x-0 tablet:pointer-events-auto
        ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'}
      `}>
        <Sidebar onClose={() => setIsSidebarOpen(false)} />
      </div>

      {/* Overlay para cerrar el menú al tocar fuera en móvil */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-[95] tablet:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Contenido Principal */}
      <main className="flex-1 p-4 tablet:p-6 lg:p-8 overflow-y-auto w-full">
        {/* Barra superior móvil: objetivo táctil grande y siempre accesible */}
        <div className="tablet:hidden sticky top-0 z-[90] -mx-4 -mt-4 mb-4 flex items-center gap-3 bg-[#1e3d6b] px-4 py-3 shadow-lg">
          <button
            type="button"
            onClick={() => setIsSidebarOpen(v => !v)}
            aria-label={isSidebarOpen ? 'Cerrar menú' : 'Abrir menú'}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#295693] shadow-md active:scale-95 touch-manipulation"
          >
            {isSidebarOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
          <span className="font-black text-white uppercase italic tracking-tight">ODEPLAC PRO</span>
        </div>
        <div className="max-w-7xl mx-auto tablet:mt-0">
          {children}
        </div>
      </main>
      
      {/* Versión e IA */}
      <div className="fixed top-4 right-4 bg-red-500 text-white text-[8px] lg:text-[10px] p-1 z-[9999] rounded">
        v.1.0-AI-MOBILE
      </div>

      <OfflineStatus />
      <ChatBox />
    </div>
  );
}