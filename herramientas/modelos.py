"""Pronóstico (auto-ARIMA) y filtro de Kalman de las series mensuales del tablero, con statsmodels.

Uso (desde la raíz del repositorio del portal, es decir la carpeta portal/ del proyecto, después de generar_tablero_datos.py):
    python herramientas/modelos.py
(desde el proyecto: python scripts/generar_modelos.py). Necesita statsmodels; lo corre también el flujo semanal de la nube.

Lee tablero/datos.json y escribe tablero/modelos.json con, para cada serie mensual (producción y precio de cada mineral,
exportaciones por mineral y empleo nacional):
  - kalman: nivel suavizado de un modelo de nivel y tendencia local (UnobservedComponents, filtro de Kalman y suavizador) con su banda
            al 95% y la pendiente mensual de la última observación (% por mes cuando la serie va en logaritmos).
  - arima:  pronóstico a 12 meses de un SARIMA elegido automáticamente (AICc, d y D por pruebas de raíz unitaria y de estacionalidad),
            con bandas al 80% y 95%, y una prueba con los últimos 12 meses (MAPE del modelo frente al ingenuo estacional:
            "mismo mes del año anterior").
Las series positivas se modelan en logaritmos (así el pronóstico no baja de cero y la variación es proporcional).
Son modelos estadísticos de la propia serie, NO un pronóstico oficial ni explican causas. Las bandas no incluyen la incertidumbre
de elegir el modelo.
"""
import os

for _v in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):  # un hilo por proceso: con varios procesos, más hilos solo se estorban
    os.environ.setdefault(_v, "1")

import json
import sys
import warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from statsmodels.tools.sm_exceptions import ConvergenceWarning
from statsmodels.tsa.stattools import adfuller
from statsmodels.tsa.statespace.sarimax import SARIMAX
from statsmodels.tsa.statespace.structural import UnobservedComponents

RAIZ = Path(__file__).resolve().parent.parent  # raíz del repositorio del portal
DATOS = RAIZ / "tablero" / "datos.json"
SALIDA = RAIZ / "tablero" / "modelos.json"
H = 12          # meses de pronóstico y de la prueba hacia atrás
MIN_OBS = 60    # series más cortas no se modelan
warnings.simplefilter("ignore", ConvergenceWarning)
warnings.simplefilter("ignore", RuntimeWarning)
warnings.simplefilter("ignore", UserWarning)


def r(x, nd=4):
    """Lista redondeada; un valor no finito (p. ej. la banda del primer mes, con inicio difuso) pasa a null para que el JSON sea válido."""
    return [round(float(v), nd) if np.isfinite(v) else None for v in x]


def fuerza_estacional(y, s=12):
    """Fuerza estacional (Hyndman): 1 - var(resto) / var(estacional + resto), tendencia por media móvil centrada."""
    if len(y) < 3 * s:
        return 0.0
    tend = np.convolve(y, np.ones(s) / s, mode="valid")
    off = (s - 1) // 2
    sub = y[off:off + len(tend)] - tend
    idx = (np.arange(len(sub)) + off) % s
    est = np.array([sub[idx == j].mean() for j in range(s)])
    resto = sub - est[idx]
    return float(max(0.0, 1 - np.var(resto) / max(np.var(sub), 1e-12)))


def dif(y, d, D, s=12):
    w = np.asarray(y, float)
    for _ in range(D):
        w = w[s:] - w[:-s]
    for _ in range(d):
        w = np.diff(w)
    return w


def elige_dD(y, s=12):
    D = 1 if len(y) >= 5 * s and fuerza_estacional(y, s) > 0.64 else 0
    d = 0
    while d < 2:
        w = dif(y, d, D, s)
        if len(w) < 20 or adfuller(w, autolag="AIC", result_object=False)[1] < 0.05:
            break
        d += 1
    return d, D


def ajusta_sarima(y, orden, est):
    trend = "c" if orden[1] + est[1] == 0 else "n"
    f = SARIMAX(y, order=orden, seasonal_order=est, trend=trend).fit(disp=False, maxiter=200)
    if not np.isfinite(f.llf) or not f.mle_retvals.get("converged", True):
        return None
    k = len(f.params)
    n = f.nobs - (orden[1] + est[1] * est[3])  # observaciones efectivas tras diferenciar
    return f, f.aic + 2 * k * (k + 1) / max(n - k - 1, 1)


def auto_arima(y, s=12):
    """Búsqueda escalonada (Hyndman y Khandakar, como auto.arima de R): con d y D fijados por pruebas, parte de 4 modelos y va
    probando vecinos (p, q en 0..3; P, Q en 0..1) mientras baje el AICc. Devuelve (resultado, orden, estacional, aicc)."""
    d, D = elige_dD(y, s)
    estacional = len(y) >= 5 * s
    vistos, mejor = {}, None

    def prueba(p, q, P, Q):
        nonlocal mejor
        clave = (p, q, P, Q)
        if clave in vistos or not (0 <= p <= 3 and 0 <= q <= 3 and 0 <= P <= 1 and 0 <= Q <= 1) or (not estacional and (P or Q)):
            return False
        est = (P, D, Q, s if estacional else 0)
        try:
            res = ajusta_sarima(y, (p, d, q), est)
        except Exception:
            res = None
        vistos[clave] = res[1] if res else np.inf
        if res and (mejor is None or res[1] < mejor[3] - 1e-6):
            mejor = (res[0], (p, d, q), est, res[1])
            return True
        return False

    for ini in [(2, 2, 1, 1), (0, 0, 0, 0), (1, 0, 1, 0), (0, 1, 0, 1)]:
        prueba(*ini)
    mejora = True
    while mejora and mejor is not None:
        mejora = False
        p, q, P, Q = (mejor[1][0], mejor[1][2], mejor[2][0], mejor[2][2])
        for dp, dq, dP, dQ in [(-1, 0, 0, 0), (1, 0, 0, 0), (0, -1, 0, 0), (0, 1, 0, 0), (0, 0, -1, 0), (0, 0, 1, 0), (0, 0, 0, -1), (0, 0, 0, 1),
                               (-1, -1, 0, 0), (1, 1, 0, 0), (-1, 1, 0, 0), (1, -1, 0, 0), (0, 0, -1, -1), (0, 0, 1, 1), (0, 0, -1, 1), (0, 0, 1, -1)]:
            if prueba(p + dp, q + dq, P + dP, Q + dQ):
                mejora = True
                break
    return mejor


def kalman(z):
    """Modelo de nivel y tendencia local (tendencia lisa): suavizado con su banda al 95% y la pendiente."""
    f = UnobservedComponents(z, level="lltrend").fit(disp=False, maxiter=300)
    nivel = f.smoothed_state[0]
    se = np.sqrt(f.smoothed_state_cov[0, 0])
    return nivel, nivel - 1.96 * se, nivel + 1.96 * se, f.smoothed_state[1]


def serie_modelos(vals):
    """Toma el último tramo continuo de la serie (sin huecos), lo modela y devuelve el diccionario de resultados."""
    idx = [i for i, x in enumerate(vals) if x is not None]
    if not idx:
        return None
    fin = idx[-1]
    ini = fin
    while ini - 1 >= 0 and vals[ini - 1] is not None:
        ini -= 1
    y = np.array(vals[ini:fin + 1], float)
    if len(y) < MIN_OBS:
        return None
    log = bool(np.all(y > 0))
    z = np.log(y) if log else y
    inv = np.exp if log else (lambda a: a)
    out = dict(ini=ini, fin=fin, n=len(y), log=log)

    nivel, lo, hi, pend = kalman(z)
    out["kalman"] = dict(nivel=r(inv(nivel)), lo=r(inv(lo)), hi=r(inv(hi)),
                         pendiente_pct=round(float((np.exp(pend[-1]) - 1) * 100), 3) if log else None,
                         pendiente=round(float(pend[-1]), 5))

    mejor = auto_arima(z)
    if mejor is None:
        return out
    f, orden, est, aicc = mejor
    fc = f.get_forecast(H)
    media = np.asarray(fc.predicted_mean)
    c80, c95 = np.asarray(fc.conf_int(alpha=0.20)), np.asarray(fc.conf_int(alpha=0.05))
    arima = dict(orden=list(orden), estacional=list(est), aicc=round(float(aicc), 2), media=r(inv(media)),
                 lo80=r(inv(c80[:, 0])), hi80=r(inv(c80[:, 1])), lo95=r(inv(c95[:, 0])), hi95=r(inv(c95[:, 1])))
    # prueba hacia atrás: mismo modelo reajustado sin los últimos H meses, contra lo observado
    if len(z) >= MIN_OBS + H:
        try:
            ft = ajusta_sarima(z[:-H], orden, est)[0]
            pred = inv(np.asarray(ft.get_forecast(H).predicted_mean))
            real, ing = y[-H:], y[-2 * H:-H]
            mape = lambda a, b: float(np.mean(np.abs(a - b) / np.maximum(np.abs(a), 1e-9)) * 100)
            arima["prueba"] = dict(meses=H, mape=round(mape(real, pred), 2), mape_ingenuo=round(mape(real, ing), 2))
        except Exception:
            pass
    out["arima"] = arima
    return out


def recoge(D):
    series = {}
    P = D["produccion"]
    for mineral, mm in P["minerales"].items():
        series[f"produccion.{mineral}"] = (P["fechas"], mm["valores"])
    pr = D["precios"]
    for mineral, v in pr["valores"].items():
        series[f"precios.{mineral}"] = (pr["fechas"], v)
    ex = D["exportaciones"]
    for mineral, v in ex["valores"].items():
        series[f"exportaciones.{mineral}"] = (ex["fechas"], v)
    em = D["empleo"]
    tot = [None] * len(em["fechas"])
    for v in em["valores"].values():
        for i, x in enumerate(v):
            if x is not None:
                tot[i] = (tot[i] or 0) + x
    series["empleo.NACIONAL"] = (em["fechas"], tot)
    return series


def main():
    if not DATOS.exists():
        sys.exit("generar_modelos: falta tablero/datos.json (corre generar_tablero_datos.py)")
    D = json.loads(DATOS.read_text(encoding="utf-8"))
    salida = {"generado": D["generado"], "horizonte": H,
              "metodo": "SARIMA elegido por AICc (statsmodels) y nivel con tendencia local por filtro de Kalman; series positivas en logaritmos",
              "series": {}}
    todas = {k: v for k, v in recoge(D).items() if not k.endswith("RESTO DE MINEROS")}
    # una serie que dejó de publicarse (último dato a más de 3 meses del final del calendario) no se proyecta
    todas = {k: v for k, v in todas.items() if max(i for i, x in enumerate(v[1]) if x is not None) >= len(v[0]) - 4}
    with ProcessPoolExecutor(max_workers=min(8, len(todas))) as ex:
        resultados = list(ex.map(serie_modelos, [v for _, v in todas.values()]))
    for (clave, (fechas, _)), res in zip(todas.items(), resultados):
        if not res:
            continue
        ini, fin = res.pop("ini"), res.pop("fin")
        res["desde"], res["hasta"] = fechas[ini], fechas[fin]
        salida["series"][clave] = res
        a = res.get("arima")
        txt = f"SARIMA{tuple(a['orden'])}x{tuple(a['estacional'])} prueba={a.get('prueba')}" if a else "sin ARIMA"
        print(f"{clave}: {res['desde']}..{res['hasta']} n={res['n']} {txt}".encode("ascii", "replace").decode(), flush=True)
    SALIDA.write_text(json.dumps(salida, ensure_ascii=False, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    print(f"{SALIDA.name}: {len(salida['series'])} series, {SALIDA.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
