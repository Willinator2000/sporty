# Sporty Backend

Der öffentliche Sportarten-Katalog ist die erste Django-Route. Sie liest dieselben
Daten aus `shared/sport-groups.json` wie das Web und Android. Das bestehende
Sporty-Backend bedient weiterhin Anmeldung, Beiträge, Nachrichten und Runden.

```sh
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python manage.py test
.venv/bin/python manage.py runserver 127.0.0.1:8000
```

Der Katalog liegt unter `/api/sports`. Er akzeptiert `q` und `category` als
optionale Suchfilter. Beispiel: `/api/sports?q=jiu+jitsu`.

## Vorschaubilder für lokale Medien

Der Django-Managementbefehl nimmt einen JPEG-Pfad oder mit `--video` eine lokale
Videodatei. FFmpeg dekodiert den ersten Videoframe. Der C++-Worker skaliert und
enkodiert ein JPEG mit libjpeg-turbo. Die Ausgabe behält das Seitenverhältnis.
Verwende den Befehl für lokale, vertrauenswürdige Dateien.

```sh
c++ -std=c++17 -Wall -Wextra media/jpeg_preview.cpp -lturbojpeg -o /tmp/sporty-jpeg-preview
export SPORTY_JPEG_PREVIEW=/tmp/sporty-jpeg-preview
.venv/bin/python manage.py media_preview training.jpg vorschau.jpg --max-edge 960
.venv/bin/python manage.py media_preview training.mp4 poster.jpg --video
```

Unter macOS mit Homebrew `-I"$(brew --prefix jpeg-turbo)/include"` und
`-L"$(brew --prefix jpeg-turbo)/lib"` zum Compileraufruf hinzufügen.
`ffmpeg` muss für Video im Suchpfad liegen.
