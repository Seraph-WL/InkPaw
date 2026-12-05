#!/bin/bash
set -eu
cc=${MINGW_CC:-x86_64-w64-mingw32-gcc}
args=("$@")
if [[ $("$cc" --version) == *clang* ]]; then
    for index in "${!args[@]}"; do
        case "${args[$index]}" in
            -lgcc) args[$index]=$("$cc" -print-libgcc-file-name) ;;
            -lgcc_eh) args[$index]=$("$cc" -print-file-name=libunwind.a) ;;
        esac
    done
fi
exec "$cc" "${args[@]}"
