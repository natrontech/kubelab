#!/bin/bash
set -eu
kubectl set selector service frontend -n images application=demo1
