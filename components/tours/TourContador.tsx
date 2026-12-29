"use client";

import { type KeyboardEvent, useState } from "react";
import { Minus, Plus } from "lucide-react";
import s from "./tours.module.css";

/**
 * Cuántos vienen. Con los botones para el grupo de siempre y escribiendo la cifra para uno grande: un
 * servicio admite hasta 150 personas y nadie aprieta «+» cien veces.
 */
export default function TourContador({
  id,
  titulo,
  detalle,
  valor,
  minimo,
  maximo,
  onCambiar,
  quitar,
  agregar,
  describe,
  invalido,
}: {
  id: string;
  titulo: string;
  detalle: string;
  valor: number;
  minimo: number;
  maximo: number;
  onCambiar: (valor: number) => void;
  quitar: string;
  agregar: string;
  describe?: string;
  invalido?: boolean;
}) {
  // Lo que se está escribiendo. Mientras no sea una cantidad posible («1» camino a «15») no cambia nada.
  const [borrador, setBorrador] = useState<string | null>(null);

  const escribir = (texto: string) => {
    const cifras = texto.replace(/\D/g, "").slice(0, 3);
    setBorrador(cifras);
    const numero = Number(cifras);
    if (cifras !== "" && numero >= minimo && numero <= maximo) onCambiar(numero);
  };
  /** Al salir, una cantidad fuera de lo posible queda en la más cercana. */
  const cerrar = () => {
    if (borrador === null) return;
    if (borrador !== "") onCambiar(Math.min(Math.max(Number(borrador), minimo), maximo));
    setBorrador(null);
  };
  const mover = (cuanto: 1 | -1) => {
    setBorrador(null);
    onCambiar(valor + cuanto);
  };

  return (
    <div className={s.contador} role="group" aria-label={titulo}>
      <div>
        <strong>{titulo}</strong>
        <small>{detalle}</small>
      </div>
      <div className={s.contadorBotones}>
        <button type="button" className={s.redondo} aria-label={quitar} disabled={valor <= minimo} onClick={() => mover(-1)}>
          <Minus aria-hidden="true" className="h-5 w-5" />
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={titulo}
          aria-describedby={describe}
          aria-invalid={invalido || undefined}
          value={borrador ?? String(valor)}
          onFocus={(evento) => evento.target.select()}
          onChange={(evento) => escribir(evento.target.value)}
          onBlur={cerrar}
          onKeyDown={(evento: KeyboardEvent) => {
            // Enter confirma la cantidad; no envía una reserva a medio llenar.
            if (evento.key !== "Enter") return;
            evento.preventDefault();
            cerrar();
          }}
        />
        <button type="button" className={s.redondo} aria-label={agregar} disabled={valor >= maximo} onClick={() => mover(1)}>
          <Plus aria-hidden="true" className="h-5 w-5" />
        </button>
        <span className="sr-only" aria-live="polite">
          {valor}
        </span>
      </div>
    </div>
  );
}
