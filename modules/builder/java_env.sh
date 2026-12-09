#!/usr/bin/env bash
# java_env.sh - Shared JDK/PATH setup for standalone builder scripts.

_agy_setup_java_env() {
    local prefix jdk_bin
    for prefix in "${PREFIX:-}" "/data/user/0/com.agy.dev/files/usr" "/data/user/0/com.agy/files/usr"; do
        [ -n "$prefix" ] || continue
        jdk_bin="$prefix/lib/jvm/java-21-openjdk/bin"
        if [ -x "$jdk_bin/javac" ] && [ -x "$jdk_bin/java" ]; then
            case ":$PATH:" in
                *":$jdk_bin:"*) ;;
                *) export PATH="$jdk_bin:$PATH" ;;
            esac
            if [ -d "$prefix/bin" ]; then
                case ":$PATH:" in
                    *":$prefix/bin:"*) ;;
                    *) export PATH="$prefix/bin:$PATH" ;;
                esac
            fi
            return 0
        fi
    done
    return 0
}
_agy_setup_java_env
