# EnterpriseTrack

Aplicación para coordinar órdenes de trabajo, medir el avance por área y controlar el inventario de una planta. **Danniel** · [@Danniel0663](https://github.com/Danniel0663)

EnterpriseTrack connects work orders, industrial progress, material movements and operational alerts in one local workspace. It uses React and TypeScript, FastAPI, PostgreSQL and Docker Compose.

**[Abrir demo pública](https://danniel0663.github.io/EnterpriseTrack/)** · Sin registro

Puedes crear órdenes, registrar avances, asociar salidas de inventario a una orden y seguir el efecto en las alertas. La demo inicia con datos ficticios y guarda tus cambios en este navegador. El entorno local incluye FastAPI y PostgreSQL para probar las mismas operaciones con persistencia en el servidor.

![Órdenes ordenadas por vencimiento, alertas y avance de las áreas con datos de demostración](docs/dashboard.png)

[Detalle de una orden de trabajo](docs/orden.png)

## Flujo de demostración

1. Crea una orden en **Órdenes de trabajo** con área, responsable, prioridad y fecha de vencimiento.
2. Abre la orden, cambia su estado a **En ejecución** y registra un avance. Cada cambio deja una entrada en el historial.
3. En **Inventario**, selecciona un material y registra una salida con el ID numérico de esa orden. La salida aparece en ambos historiales.
4. Revisa **Alertas** para localizar órdenes bloqueadas o vencidas y materiales en el punto de reposición.
5. Completa la orden al 100 %. El tablero y las alertas se actualizan con los cambios.

La carga inicial es ficticia e incluye 12 órdenes en cuatro áreas y ocho materiales. Puedes iniciar una base vacía mediante `ET_DEMO=0` en `.env` antes del primer arranque.

## Ejecutar en local

Requiere Docker Compose y Python para generar las claves locales.

```powershell
python scripts/configure.py
docker compose up -d --build --wait --wait-timeout 260
```

- [Aplicación en el puerto 8083](http://127.0.0.1:8083)
- [Documentación interactiva de la API](http://127.0.0.1:8083/api/docs)
- [Estado de la base y API](http://127.0.0.1:8083/api/health)

Los servicios comparten una red de Docker. Nginx expone la aplicación y la API en el mismo origen, en la interfaz local. PostgreSQL utiliza un volumen persistente. `docker compose down` detiene la aplicación y conserva el volumen.

## Arquitectura y reglas

```mermaid
flowchart LR
    B["React y TypeScript"] --> N["Nginx · mismo origen"]
    N --> A["FastAPI · órdenes, inventario y alertas"]
    A --> D[("PostgreSQL · saldos e historial")]
```

- **Órdenes.** El avance es no decreciente. Una orden completada queda al 100 %. Un bloqueo requiere una nota y conserva el progreso. La versión impide sobrescribir cambios concurrentes.
- **Inventario.** Una salida solo se vincula a una orden en ejecución. El saldo y el movimiento se guardan juntos. Las salidas simultáneas se serializan al bloquear la fila del material.
- **Reintentos.** Las altas de órdenes y los movimientos aceptan un identificador de solicitud para evitar duplicados por reenvío.
- **Alertas.** PostgreSQL las deriva del estado actual. Se actualizan al completar una orden, desbloquearla o reponer un material. Las fechas operativas usan la zona de Bogotá.

## Pruebas

Las pruebas unitarias se ejecutan desde `backend/`. Las de integración y de navegador escriben datos de prueba. Usa una instancia separada para ejecutarlas.

```powershell
$env:ET_WEB_PORT = '18083'
docker compose -p enterprisetrack-check up -d --build --wait --wait-timeout 260
$env:ET_TEST_URL = 'http://127.0.0.1:18083'
python -m pip install -r backend/requirements-dev.txt
Push-Location backend
python -m pytest -q
Pop-Location
Push-Location frontend
npm ci
npx playwright install chromium
npm run test:e2e
Pop-Location
```

El workflow de GitHub Actions construye el stack y repite las pruebas contra PostgreSQL y Chromium. [Detalles de verificación](docs/VERIFICATION.md).

## Alcance

La demostración se ejecuta en el equipo local como un espacio de trabajo compartido. La autenticación y los roles por usuario quedan fuera del alcance de este proyecto de portafolio.
