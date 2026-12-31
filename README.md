# Entreno

**Android app for keeping a gym log**, custom-made so my brother could follow his training plan day by day.

It works without Internet: all data stays on the phone. Available in **English and Spanish**.

> The code is in a private repository. The screenshots use sample data.

<p>
  <img src="capturas/hoy.png" width="200" alt="Today screen with the rest timer running">
  <img src="capturas/cal.png" width="200" alt="Monthly calendar">
  <img src="capturas/resumen.png" width="200" alt="Summary with comparison">
  <img src="capturas/cuerpo.png" width="200" alt="Body measurements with a chart">
</p>

## Try it on iPhone
1. Open **https://susyglez.github.io/Entreno-app/app/** in **Safari**.
2. Tap **Share** (the square with the arrow) → **Add to Home Screen**.
3. Open Entreno from the new icon. It works offline and your data stays on your iPhone.

In the web version, the rest timer only sounds while the app is open (the screen stays on during the rest). PDFs are read on the iPhone; only their text is saved, not the original file.

## What it does

### Train
- **Routine of the day**: today's exercises, with their target sets and reps.
- **Rest timer** of 1:30 that sounds and vibrates even with the screen off.
- **Set-by-set log**: reps, reps in reserve (RIR) and weight used.
- **Gym, machine, machine settings and photo**: where you trained, which machine you used and how it's adjusted (seat, roller, backrest level…), so you can set it up the same way every week.

### Plan
- **Calendar** with each day's progress.
- **Change days**: if you couldn't go one day, the routine is pushed to the next day or moved to another one.
- Editable **weekly plan**, and import of the **nutritionist's PDFs** (weekly diet and routines).

<p>
  <img src="capturas/plan.png" width="200" alt="Weekly plan">
  <img src="capturas/mover.png" width="200" alt="Moving a routine to another day">
</p>

### See progress
- **Summary** of each workout with weight, reps and RIR per set.
- **Comparison** with the previous time: which exercises went up in weight or reps.
- **My body**: weight, body fat, muscle mass and measurements, with a chart.

### Protect the data
- Safe saving that doesn't get corrupted if the app closes suddenly.
- **Backup** by WhatsApp or email, and automatic copy to a folder on the phone.
- Updates install over the previous version without losing history.

## How it's built
- **Interface**: HTML, CSS and JavaScript with no frameworks, inside a WebView.
- **Native parts in Java**: exact rest alarm, notifications, backup, PDF reading
  (`PdfRenderer`) and photos reduced with `ImageDecoder`.
- **Built without Gradle**, with a script that uses the Android SDK tools directly
  (aapt2, javac, d8, zipalign and apksigner).
- Designed for a Samsung Galaxy A56 with Android 16; works on Android 13 and later.
