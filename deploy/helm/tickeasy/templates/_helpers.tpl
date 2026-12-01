{{/* Labels of one component; call with (dict "root" $ "name" $name). */}}
{{- define "tickeasy.selectorLabels" -}}
app.kubernetes.io/name: {{ .name }}
app.kubernetes.io/instance: {{ .root.Release.Name }}
{{- end }}

{{- define "tickeasy.labels" -}}
{{ include "tickeasy.selectorLabels" . }}
app.kubernetes.io/part-of: tickeasy
app.kubernetes.io/managed-by: {{ .root.Release.Service }}
helm.sh/chart: {{ .root.Chart.Name }}-{{ .root.Chart.Version }}
{{- end }}

{{/* Whether a component is a Spring Boot service (every component but the Web App). */}}
{{- define "tickeasy.isJava" -}}
{{- if ne .java false }}true{{ end }}
{{- end }}

{{/* Plain environment of a component: Java defaults, database settings, then its own. */}}
{{- define "tickeasy.env" -}}
{{- $c := .component -}}
{{- $env := dict -}}
{{- if include "tickeasy.isJava" $c }}{{ $env = merge $env (deepCopy .root.Values.java.env) }}{{ end -}}
{{- if $c.database }}
{{- $env = merge (dict "POSTGRES_USER" $c.database) $env (deepCopy .root.Values.java.databaseEnv) -}}
{{- end -}}
{{- $env = mergeOverwrite $env (deepCopy ($c.env | default dict)) -}}
{{- toYaml $env -}}
{{- end }}

{{/* Secret environment of a component: env var name -> cloud secret name. */}}
{{- define "tickeasy.secrets" -}}
{{- $c := .component -}}
{{- $s := dict -}}
{{- if include "tickeasy.isJava" $c }}{{ $s = merge $s (deepCopy .root.Values.java.secrets) }}{{ end -}}
{{- if $c.database }}{{ $_ := set $s "POSTGRES_PASSWORD" (printf "postgres-%s-password" $c.database) }}{{ end -}}
{{- $s = mergeOverwrite $s (deepCopy ($c.secrets | default dict)) -}}
{{- /* Secrets of an external integration, only once the stack holds its credentials. */ -}}
{{- range $flag, $m := ($c.integrationSecrets | default dict) }}
{{- if index ($.root.Values.infra.integrations | default dict) $flag }}{{ $s = mergeOverwrite $s (deepCopy $m) }}{{ end }}
{{- end -}}
{{- toYaml $s -}}
{{- end }}

{{/* Lowest replica count a component runs with: main plus spot, each its HPA minimum or fixed. */}}
{{- define "tickeasy.minReplicas" -}}
{{- $main := 0 -}}
{{- if .hpa }}{{ $main = int .hpa.min }}{{ else }}{{ $main = int (.replicas | default 1) }}{{ end -}}
{{- $spot := 0 -}}
{{- if .spot }}{{ if .spot.hpa }}{{ $spot = int .spot.hpa.min }}{{ else }}{{ $spot = int (.spot.replicas | default 1) }}{{ end }}{{ end -}}
{{ add $main $spot }}
{{- end }}
