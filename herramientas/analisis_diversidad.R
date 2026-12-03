# =====================================================================
# AndeanBio-AI · Análisis de diversidad y posibles duplicados (OE4)
# Tesis: caracterización de 25 entradas de papa nativa, oca, olluco y
# mashua del banco de germoplasma CRIBA – UNSAAC, Moray, Cusco.
#
# Qué hace, por especie:
#   1. Distancia de Gower con variables cuantitativas y cualitativas.
#   2. Agrupamiento jerárquico UPGMA (método "average"), el mismo que
#      usa la plataforma web, para que los resultados coincidan.
#   3. Correlación cofenética (calidad del dendrograma).
#   4. Número de morfotipos con el umbral elegido.
#   5. Parejas de entradas con distancia muy baja (posibles duplicados).
#   6. Ranking de precocidad (cuartil inferior de días a madurez).
# Guarda los dendrogramas en PNG y las tablas en CSV en resultados/.
#
# Uso: abre RStudio en la carpeta del proyecto y ejecuta todo el script.
# Paquetes: install.packages(c("cluster", "dplyr", "readr"))
# =====================================================================

library(cluster)
library(dplyr)
library(readr)

ARCHIVO <- "datos/datos_moray.csv"   # cambia a "datos/datos_demo.csv" para probar
UMBRAL  <- 0.10                      # distancia de Gower para definir morfotipos
UMBRAL_DUPLICADO <- 0.05             # parejas por debajo de esto: posibles duplicados

dir.create("resultados", showWarnings = FALSE)

# Acepta coma o punto y coma como separador, y decimales con coma
lectura <- function(ruta) {
  primera <- readLines(ruta, n = 1, encoding = "UTF-8")
  if (lengths(regmatches(primera, gregexpr(";", primera))) >
      lengths(regmatches(primera, gregexpr(",", primera)))) {
    read_delim(ruta, delim = ";", locale = locale(decimal_mark = ","), show_col_types = FALSE)
  } else {
    read_csv(ruta, show_col_types = FALSE)
  }
}
datos <- lectura(ARCHIVO)

cuantitativas <- c("pct_emergencia", "altura_cm", "num_tuberculos_planta",
                   "peso_tuberculos_planta_g", "rendimiento_tha",
                   "dds_emergencia", "dds_inicio_tuberizacion", "dds_inicio_floracion",
                   "dds_plena_floracion", "dds_madurez", "periodo_vegetativo")
cualitativas  <- c("habito_planta", "color_flor_rhs", "forma_tuberculo",
                   "color_piel_rhs", "color_pulpa_rhs")

datos <- datos %>%
  mutate(across(all_of(cuantitativas), as.numeric),
         across(all_of(cualitativas), ~ factor(trimws(tolower(.x)))))

resumen_morfotipos <- list()
todas_parejas <- list()

for (esp in unique(datos$especie)) {
  sub <- datos %>% filter(especie == esp)
  vars <- c(cuantitativas, cualitativas)
  # Entradas con al menos la mitad de las variables registradas
  completas <- rowSums(!is.na(sub[, vars])) >= length(vars) / 2
  sub <- sub[completas, ]
  if (nrow(sub) < 3) {
    message("Sin datos suficientes para ", esp, " (", nrow(sub), " entradas).")
    next
  }
  # Quita variables sin variación o vacías en esta especie
  usar <- vars[sapply(vars, function(v) length(unique(na.omit(sub[[v]]))) > 1)]
  X <- as.data.frame(sub[, usar])
  rownames(X) <- sub$codigo_criba

  D  <- daisy(X, metric = "gower")
  hc <- hclust(D, method = "average")            # UPGMA
  cof <- cor(cophenetic(hc), D)                  # > 0.7 se considera adecuado
  grupos <- cutree(hc, h = UMBRAL)

  # Dendrograma
  png(file.path("resultados", paste0("dendrograma_", gsub(" ", "_", esp), ".png")),
      width = 1600, height = 1000, res = 160)
  plot(hc, main = paste0(esp, " · UPGMA sobre distancia de Gower"),
       sub = sprintf("Correlación cofenética = %.3f · umbral = %.2f", cof, UMBRAL),
       xlab = "", ylab = "Distancia de Gower", hang = -1, cex = 0.8)
  abline(h = UMBRAL, col = "orange", lty = 2, lwd = 2)
  rect.hclust(hc, h = UMBRAL, border = "darkgreen")
  dev.off()

  # Parejas más parecidas
  M <- as.matrix(D)
  idx <- which(upper.tri(M) & M <= UMBRAL, arr.ind = TRUE)
  if (nrow(idx) > 0) {
    parejas <- data.frame(
      especie = esp,
      entrada_1 = rownames(M)[idx[, 1]],
      entrada_2 = rownames(M)[idx[, 2]],
      distancia_gower = round(M[idx], 4)
    ) %>%
      mutate(posible_duplicado = distancia_gower <= UMBRAL_DUPLICADO) %>%
      arrange(distancia_gower)
    todas_parejas[[esp]] <- parejas
  }

  resumen_morfotipos[[esp]] <- data.frame(
    especie = esp,
    entradas_analizadas = nrow(sub),
    variables_usadas = length(usar),
    morfotipos = length(unique(grupos)),
    correlacion_cofenetica = round(cof, 3)
  )
  write_csv(data.frame(codigo_criba = names(grupos), morfotipo = grupos),
            file.path("resultados", paste0("morfotipos_", gsub(" ", "_", esp), ".csv")))
}

resumen <- bind_rows(resumen_morfotipos)
parejas <- bind_rows(todas_parejas)
print(resumen)
print(parejas)
write_csv(resumen, "resultados/resumen_morfotipos.csv")
write_csv(parejas, "resultados/parejas_similares.csv")

# Precocidad: cuartil inferior de días a madurez dentro de cada especie
precocidad <- datos %>%
  filter(!is.na(dds_madurez)) %>%
  group_by(especie) %>%
  mutate(q1 = quantile(dds_madurez, 0.25),
         precoz = dds_madurez <= q1) %>%
  arrange(especie, dds_madurez) %>%
  select(especie, codigo_criba, dds_madurez, rendimiento_tha, precoz)
write_csv(precocidad, "resultados/precocidad.csv")
print(precocidad %>% filter(precoz))
