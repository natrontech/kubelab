#!/bin/bash
kubectl create serviceaccount pod-reader -n team-a
kubectl create role pod-role -n team-a --verb=get,list,create,update,delete --resource=pods
kubectl create rolebinding pod-role-binding -n team-a --role=pod-role --serviceaccount=team-a:pod-reader
kubectl auth can-i get pods -n team-a --as=system:serviceaccount:team-a:pod-reader
