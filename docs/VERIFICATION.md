# EnterpriseTrack · Verificación

**Danniel** · [@Danniel0663](https://github.com/Danniel0663)

El tablero parte de datos ficticios de producción, ensamble, calidad y mantenimiento. Al preparar una base de demostración se observaron 12 órdenes, ocho materiales y seis alertas iniciales. Los vencimientos se calculan al crear la base para que la demostración siga siendo reproducible.

| Comprobación | Resultado |
| --- | --- |
| Docker Compose | PostgreSQL 17.12, FastAPI y Nginx ejecutados en Windows mediante Docker Desktop. El servicio de inicialización terminó correctamente. |
| API y PostgreSQL | 19 pruebas, incluidas cinco de integración HTTP. Se comprobaron el historial de órdenes, el rechazo de versiones antiguas, la idempotencia de solicitudes y las salidas simultáneas. |
| Navegador | Pasaron dos pruebas en Chromium. Se comprobó la vista móvil, la creación y cierre de una orden, la salida de material vinculada y la desaparición de la alerta tras reponer el saldo. |
| Persistencia y alertas | Crear una orden deja un evento de auditoría. Las salidas se enlazan a la orden y el saldo nunca queda negativo. Las alertas se resuelven al corregir la causa. |

Las verificaciones que modifican datos usan un proyecto Compose separado. La captura y los indicadores del README corresponden a la demostración inicial.

GitHub Actions ejecuta Chromium en la imagen oficial de Playwright fijada en el workflow. El primer runner usó Ubuntu 26.04, una versión fuera de la matriz de soporte de Playwright 1.57. El contenedor mantiene el entorno de navegador utilizado en la comprobación local.
