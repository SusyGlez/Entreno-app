# Entreno

**App Android para llevar el registro del gimnasio**, hecha a la medida para que mi hermano siguiera su plan de entrenamiento día a día.

Funciona sin Internet: todos los datos se quedan en el celular. Está en **español e inglés** (*Spanish and English*).

> El código está en un repositorio privado. Las capturas usan datos de ejemplo.

<p>
  <img src="capturas/hoy.png" width="200" alt="Pantalla Hoy con el descanso en curso">
  <img src="capturas/cal.png" width="200" alt="Calendario del mes">
  <img src="capturas/resumen.png" width="200" alt="Resumen con comparativa">
  <img src="capturas/cuerpo.png" width="200" alt="Medidas corporales con gráfica">
</p>

## Pruébala en iPhone
1. Abre **https://susyglez.github.io/Entreno-app/app/** en **Safari**.
2. Toca **Compartir** (el cuadro con la flecha) → **Agregar a pantalla de inicio**.
3. Abre Entreno desde el ícono nuevo. Funciona sin conexión y tus datos se quedan en tu iPhone.

En la versión web el descanso suena solo con la app abierta (la pantalla no se apaga durante el descanso). Los PDF se leen dentro del iPhone; solo se guarda su texto, no el archivo original.

## Qué hace

### Entrenar
- **Rutina del día**: los ejercicios que tocan hoy, con sus series y repeticiones objetivo.
- **Descanso cronometrado** de 1:30 que suena y vibra aunque la pantalla esté apagada.
- **Registro por serie**: repeticiones, repeticiones en reserva (RIR) y peso usado.
- **Gimnasio, máquina, ajustes de la máquina y foto**: dónde se entrenó, con qué máquina y cómo se ajusta (nivel del asiento, del rodillo, del respaldo…), para dejarla igual cada semana.

### Planear
- **Calendario** con el avance de cada día.
- **Cambiar de día**: si un día no se pudo ir, la rutina se recorre al día siguiente o se mueve a otro día.
- **Plan semanal** editable, y lectura de los **PDF del nutriólogo** (dieta por semana y rutinas).

<p>
  <img src="capturas/plan.png" width="200" alt="Plan semanal">
  <img src="capturas/mover.png" width="200" alt="Cambiar una rutina de día">
</p>

### Ver el progreso
- **Resumen** de cada entrenamiento con peso, repeticiones y RIR por serie.
- **Comparativa** contra la vez anterior: qué ejercicios subieron de peso o de repeticiones.
- **Mi cuerpo**: peso, grasa, masa muscular y medidas, con gráfica.

### Cuidar los datos
- Guardado seguro que no se corrompe si la app se cierra de golpe.
- **Respaldo** por WhatsApp o correo, y copia automática a una carpeta del celular.
- Actualizaciones que se instalan encima, sin perder el historial.

## Cómo está hecha
- **Interfaz**: HTML, CSS y JavaScript sin librerías, dentro de un WebView.
- **Partes nativas en Java**: alarma exacta del descanso, notificaciones, respaldo, lectura de PDF
  (`PdfRenderer`) y fotos reducidas con `ImageDecoder`.
- **Compilación sin Gradle**, con un script que usa directamente las herramientas del SDK de Android
  (aapt2, javac, d8, zipalign y apksigner).
- Pensada para un Samsung Galaxy A56 con Android 16; funciona desde Android 13.
