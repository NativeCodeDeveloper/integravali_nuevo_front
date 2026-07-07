"use client";

import { useState, useEffect } from "react";
import toast from "react-hot-toast";
import { useRouter } from "next/navigation";

export default function AgendaProfesionales() {
  const API = process.env.NEXT_PUBLIC_API_URL;
  const router = useRouter();
  const [listaProfesionales, setListaProfesionales] = useState([]);

  function obtenerColorTarjeta(index) {
    if (index % 3 === 0) return "bg-[#1ea7b1]";
    if (index % 3 === 1) return "bg-[#69b76d]";
    return "bg-[#9bc915]";
  }

  function irAgendaProfesional(id_profesional) {
    router.push(`/agendaEspecificaProfersional/${id_profesional}`);
  }

  async function seleccionarProfesionales() {
    try {
      const res = await fetch(`${API}/profesionales/seleccionarTodosProfesionales`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        mode: "cors",
      });

      const dataProfesionales = await res.json();
      setListaProfesionales(dataProfesionales);
    } catch {
      return toast.error("No ha sido posible listar profesionales, contacte a soporte IT");
    }
  }

  useEffect(() => {
    seleccionarProfesionales();
  }, []);

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#eef8f7_0%,#ffffff_28%,#f7fbf5_100%)] px-4 py-10 sm:px-6 lg:px-8">
      <section className="mx-auto flex w-full max-w-6xl flex-col gap-8 rounded-[2rem] border border-[#d2ece6] bg-white/90 p-6 shadow-[0_20px_60px_rgba(71,150,150,0.16)] backdrop-blur sm:p-8 lg:p-10">
        <div className="flex flex-col gap-4 border-b border-[#cfe7e2] pb-6">
          <div className="flex items-center gap-3">
            <span className="h-3 w-3 rounded-full bg-[#1ea7b1]" />
            <span className="h-3 w-3 rounded-full bg-[#69b76d]" />
            <span className="h-3 w-3 rounded-full bg-[#9bc915]" />
          </div>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="text-sm font-semibold uppercase tracking-[0.35em] text-[#5f9b9d]">
                Integravali
              </p>
              <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#2f5f63] sm:text-4xl">
                Selecciona al profesional con quien quieres agendar
              </h1>
            </div>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {listaProfesionales.map((profesional, index) => (
            <button
              key={profesional.id_profesional}
              type="button"
              onClick={() => irAgendaProfesional(profesional.id_profesional)}
              className="group flex min-h-[260px] flex-col justify-between overflow-hidden rounded-[1.75rem] border border-[#d8eeea] bg-white p-6 text-left shadow-[0_18px_36px_rgba(75,139,137,0.10)] transition duration-300 hover:-translate-y-1 hover:border-[#7dc0ba] hover:shadow-[0_24px_48px_rgba(75,139,137,0.18)]"
            >
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <span className="inline-flex rounded-full bg-[#edf8f6] px-3 py-1 text-xs font-semibold uppercase tracking-[0.3em] text-[#4f989b]">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className={`h-11 w-11 rounded-2xl ${obtenerColorTarjeta(index)}`} />
                </div>

                <div>
                  <h2 className="text-2xl font-semibold leading-tight text-[#234b51]">
                    {profesional.nombreProfesional}
                  </h2>
                  <p className="mt-3 text-base font-medium text-[#63979a]">
                    {profesional.descripcionProfesional || "Profesional Integravali"}
                  </p>
                </div>
              </div>

              <div className="mt-8 flex items-center justify-between rounded-2xl bg-[#5eaaaf] px-4 py-3 text-white transition duration-300 group-hover:bg-[#4a999e]">
                <span className="text-sm font-semibold uppercase tracking-[0.18em]">
                  Ir a su agenda
                </span>
                <span className="text-2xl leading-none">↗</span>
              </div>
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
