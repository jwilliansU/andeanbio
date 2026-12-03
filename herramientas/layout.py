# Disposición de campo (numeración izquierda→derecha, arriba→abajo)
SECTORES=[5,5,5,5,5,4,4,1]          # filas por sector
COLS=[3,3,3,3,3,3,3,1]
ESP=[("M","Mashua","Tropaeolum tuberosum"),("U","Olluco","Ullucus tuberosus"),("P","Papa nativa","Solanum spp."),("O","Oca","Oxalis tuberosa")]
def disposicion():
    codigos=[(l,n,s,f"CRIBA-{l}{i:02d}") for l,n,s in ESP for i in range(1,26)]
    out=[];k=0
    for si,(nf,nc) in enumerate(zip(SECTORES,COLS),start=1):
        for f in range(1,nf+1):
            for c in range(1,nc+1):
                l,n,s,cod=codigos[k];k+=1
                out.append(dict(codigo=cod,letra=l,especie=n,cient=s,sector=si,fila=f,columna=c))
    assert k==100
    return out
